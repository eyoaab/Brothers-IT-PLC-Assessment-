"""Printable e-ticket documents (PDF, one page per ticket).

Each page is one ticket laid out like a boarding pass: a dark main part with
the event details and a white tear-off stub with the QR code, separated by a
perforated line with notches. Colours follow the web app (orange brand accent,
teal for "valid", red for "cancelled").
"""

import io
from collections.abc import Iterable, Sequence

from django.http import HttpResponse
from reportlab.lib.colors import Color, HexColor
from reportlab.lib.pagesizes import A5, landscape
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

from apps.core.timezones import event_local

from . import qr
from .models import Ticket, TicketStatus

PAGE_SIZE = landscape(A5)  # 210 × 148 mm

# Palette (matches the web app's tokens).
PAGE = HexColor("#f4f4f5")
INK = HexColor("#1a1a1a")
CARD_LINE = HexColor("#e4e4e7")
ORANGE = HexColor("#ffa116")
ORANGE_DEEP = HexColor("#ff8400")
ORANGE_LIGHT = HexColor("#ffbe4d")
MUTED_ON_DARK = HexColor("#a1a1aa")
MUTED = HexColor("#71717a")
WHITE = HexColor("#ffffff")

STATUS_STYLE = {
    TicketStatus.VALID: ("VALID", HexColor("#e3f7f4"), HexColor("#00a38f")),
    TicketStatus.USED: ("USED", HexColor("#f4f4f5"), HexColor("#71717a")),
    TicketStatus.CANCELLED: ("CANCELLED", HexColor("#ffebef"), HexColor("#f2264b")),
}

# Card geometry.
CARD_X, CARD_Y = 10 * mm, 20 * mm
CARD_W, CARD_H = 190 * mm, 116 * mm
RADIUS = 5 * mm
STUB_W = 62 * mm
PERF_X = CARD_X + CARD_W - STUB_W
NOTCH = 4.5 * mm
PAD = 9 * mm


# ── small drawing helpers ─────────────────────────────────────────────────────


def _alpha(color: Color, alpha: float) -> Color:
    return Color(color.red, color.green, color.blue, alpha=alpha)


def _fit(text: str, font: str, size: float, max_width: float, min_size: float = 7) -> float:
    """Largest font size ≤ ``size`` at which ``text`` fits in ``max_width``."""
    while size > min_size and stringWidth(text, font, size) > max_width:
        size -= 0.5
    return size


def _ellipsize(text: str, font: str, size: float, max_width: float) -> str:
    if stringWidth(text, font, size) <= max_width:
        return text
    while text and stringWidth(text + "…", font, size) > max_width:
        text = text[:-1]
    return text.rstrip() + "…"


def _tracked(pdf: canvas.Canvas, x: float, y: float, text: str, font: str, size: float, spacing: float = 1.2) -> None:
    """Letter-spaced uppercase label."""
    t = pdf.beginText(x, y)
    t.setFont(font, size)
    t.setCharSpace(spacing)
    t.textLine(text.upper())
    t.setCharSpace(0)  # character spacing is page state in PDF: don't let it leak into later text
    pdf.drawText(t)


def _tracked_width(text: str, font: str, size: float, spacing: float = 1.2) -> float:
    return stringWidth(text.upper(), font, size) + spacing * max(len(text) - 1, 0)


def _ticket_glyph(pdf: canvas.Canvas, cx: float, cy: float, w: float, h: float, color: Color) -> None:
    """A ticket silhouette with side notches, centred on (cx, cy)."""
    r, n = h * 0.16, h * 0.2
    x0, y0, x1, y1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
    p = pdf.beginPath()
    p.moveTo(x0 + r, y0)
    p.lineTo(x1 - r, y0)
    p.arcTo(x1 - 2 * r, y0, x1, y0 + 2 * r, startAng=270, extent=90)
    p.lineTo(x1, cy - n)
    p.arcTo(x1 - n, cy - n, x1 + n, cy + n, startAng=270, extent=-180)
    p.lineTo(x1, y1 - r)
    p.arcTo(x1 - 2 * r, y1 - 2 * r, x1, y1, startAng=0, extent=90)
    p.lineTo(x0 + r, y1)
    p.arcTo(x0, y1 - 2 * r, x0 + 2 * r, y1, startAng=90, extent=90)
    p.lineTo(x0, cy + n)
    p.arcTo(x0 - n, cy - n, x0 + n, cy + n, startAng=90, extent=-180)
    p.lineTo(x0, y0 + r)
    p.arcTo(x0, y0, x0 + 2 * r, y0 + 2 * r, startAng=180, extent=90)
    p.close()
    pdf.setFillColor(color)
    pdf.drawPath(p, stroke=0, fill=1)


def _brand_mark(pdf: canvas.Canvas, x: float, y: float, size: float) -> None:
    """The app's mark: orange gradient tile with a tilted dark ticket."""
    pdf.saveState()
    tile = pdf.beginPath()
    tile.roundRect(x, y, size, size, size * 0.25)
    pdf.clipPath(tile, stroke=0, fill=0)
    pdf.linearGradient(x, y + size, x + size, y, (ORANGE_LIGHT, ORANGE_DEEP), extend=True)
    pdf.restoreState()

    pdf.saveState()
    pdf.translate(x + size / 2, y + size / 2)
    pdf.rotate(14)
    _ticket_glyph(pdf, 0, 0, size * 0.62, size * 0.38, INK)
    pdf.setStrokeColor(ORANGE)
    pdf.setLineWidth(size * 0.045)
    pdf.setDash(size * 0.01, size * 0.07)
    pdf.setLineCap(1)
    perf = size * 0.11
    pdf.line(perf, -size * 0.13, perf, size * 0.13)
    pdf.restoreState()


def _pill(pdf: canvas.Canvas, x: float, y: float, text: str, bg: Color, fg: Color, size: float = 7.5, centre: bool = False) -> float:
    """Rounded label; returns its width. ``y`` is the pill's bottom edge."""
    width = _tracked_width(text, "Helvetica-Bold", size, 1) + 5 * mm
    height = size + 3.4 * mm
    if centre:
        x -= width / 2
    pdf.saveState()
    pdf.setFillColor(bg)
    pdf.roundRect(x, y, width, height, height / 2, stroke=0, fill=1)
    pdf.setFillColor(fg)
    _tracked(pdf, x + 2.5 * mm, y + 1.75 * mm + size * 0.12, text, "Helvetica-Bold", size, 1)
    pdf.restoreState()
    return width


def _field(pdf: canvas.Canvas, x: float, y: float, label: str, value: str, width: float, *, size: float = 11, label_color: Color = ORANGE) -> None:
    pdf.setFillColor(label_color)
    _tracked(pdf, x, y, label, "Helvetica-Bold", 6.5, 1.1)
    pdf.setFillColor(WHITE)
    fitted = _fit(value, "Helvetica-Bold", size, width, min_size=8)
    pdf.setFont("Helvetica-Bold", fitted)
    pdf.drawString(x, y - 5.2 * mm, _ellipsize(value, "Helvetica-Bold", fitted, width))


def _when(ticket: Ticket) -> tuple[str, str]:
    start = event_local(ticket.booking.event.start_at)
    end = event_local(ticket.booking.event.end_at)
    date = start.strftime("%a %d %b %Y")
    if start.date() == end.date():
        time = f"{start:%H:%M} – {end:%H:%M} {end:%Z}".strip()
    else:
        time = f"{start:%H:%M} → {end:%a %d %b, %H:%M}"
    return date, time


# ── the ticket ────────────────────────────────────────────────────────────────


def _card_shape(pdf: canvas.Canvas):
    p = pdf.beginPath()
    p.roundRect(CARD_X, CARD_Y, CARD_W, CARD_H, RADIUS)
    return p


def _draw_background(pdf: canvas.Canvas) -> None:
    width, height = PAGE_SIZE
    pdf.setFillColor(PAGE)
    pdf.rect(0, 0, width, height, stroke=0, fill=1)

    # Soft drop shadow.
    pdf.saveState()
    for spread, alpha in ((2.4, 0.03), (1.4, 0.04), (0.6, 0.05)):
        pdf.setFillColor(_alpha(INK, alpha))
        pdf.roundRect(CARD_X - spread * mm / 2, CARD_Y - spread * mm, CARD_W + spread * mm, CARD_H + spread * mm / 2, RADIUS + spread * mm / 2, stroke=0, fill=1)
    pdf.restoreState()  # transparency is page state too: the card itself is opaque


def _draw_main(pdf: canvas.Canvas, ticket: Ticket, index: int, total: int) -> None:
    event = ticket.booking.event
    main_w = PERF_X - CARD_X
    left = CARD_X + PAD
    inner = main_w - 2 * PAD
    top = CARD_Y + CARD_H

    # Dark base with an orange glow top-right and a teal glow bottom-left.
    pdf.saveState()
    area = pdf.beginPath()
    area.rect(CARD_X, CARD_Y, main_w, CARD_H)
    pdf.clipPath(area, stroke=0, fill=0)
    pdf.setFillAlpha(1)
    pdf.radialGradient(PERF_X - 8 * mm, top, 95 * mm, (HexColor("#5c3d12"), INK), extend=True)
    pdf.radialGradient(CARD_X, CARD_Y, 70 * mm, (HexColor("#0f3b36"), INK), extend=False)
    # Faint rings for depth.
    pdf.setStrokeColor(_alpha(WHITE, 0.06))
    pdf.setLineWidth(0.8)
    for r in (26, 38, 50):
        pdf.circle(PERF_X - 18 * mm, CARD_Y + 18 * mm, r * mm, stroke=1, fill=0)
    pdf.restoreState()

    # Header: brand + category.
    mark = 8 * mm
    y = top - PAD - mark
    _brand_mark(pdf, left, y, mark)
    pdf.setFont("Helvetica-Bold", 11)
    pdf.setFillColor(WHITE)
    word_x = left + mark + 2.6 * mm
    word_y = y + mark / 2 - 3.6
    pdf.drawString(word_x, word_y, "Brothers")
    pdf.setFillColor(ORANGE)
    pdf.drawString(word_x + stringWidth("Brothers", "Helvetica-Bold", 11), word_y, "Tickets")

    category = event.get_category_display()
    chip_w = _tracked_width(category, "Helvetica-Bold", 7, 1) + 5 * mm
    _pill(pdf, left + inner - chip_w, y + mark / 2 - (7 + 3.4 * mm) / 2, category, _alpha(WHITE, 0.12), WHITE, size=7)

    # Title (up to two lines) and organizer.
    y -= 13 * mm
    size = 24
    lines = simpleSplit(event.title, "Helvetica-Bold", size, inner)
    if len(lines) > 2:
        size = 19
        lines = simpleSplit(event.title, "Helvetica-Bold", size, inner)
        if len(lines) > 2:
            lines = [lines[0], _ellipsize(" ".join(lines[1:]), "Helvetica-Bold", size, inner)]
    pdf.setFillColor(WHITE)
    pdf.setFont("Helvetica-Bold", size)
    for line in lines:
        pdf.drawString(left, y, line)
        y -= size * 1.12
    pdf.setFont("Helvetica", 9.5)
    pdf.setFillColor(MUTED_ON_DARK)
    pdf.drawString(left, y + 1.5 * mm, _ellipsize(f"by {event.organizer.organization_name}", "Helvetica", 9.5, inner))

    # When and where: date and time side by side, the venue on its own row.
    date, time = _when(ticket)
    half = inner / 2
    _field(pdf, left, CARD_Y + 56 * mm, "Date", date, half - 4 * mm)
    _field(pdf, left + half, CARD_Y + 56 * mm, "Time", time, half)
    _field(pdf, left, CARD_Y + 42 * mm, "Venue", event.venue, inner)

    # Divider, then who and what.
    pdf.setStrokeColor(_alpha(WHITE, 0.14))
    pdf.setLineWidth(0.6)
    pdf.line(left, CARD_Y + 31 * mm, left + inner, CARD_Y + 31 * mm)

    item = ticket.booking_item
    holder = ticket.booking.customer_name or ticket.booking.customer_email or "Guest"
    quarter = inner / 4
    bottom_y = CARD_Y + 23 * mm
    _field(pdf, left, bottom_y, "Ticket holder", holder, quarter * 1.4 - 3 * mm, size=10, label_color=MUTED_ON_DARK)
    _field(pdf, left + quarter * 1.4, bottom_y, "Price", f"ETB {item.unit_price:,.2f}", quarter * 0.9 - 3 * mm, size=10, label_color=MUTED_ON_DARK)
    _field(pdf, left + quarter * 2.3, bottom_y, "Booking", ticket.booking.reference, quarter * 1.7, size=10, label_color=MUTED_ON_DARK)

    pdf.setFont("Helvetica", 7)
    pdf.setFillColor(_alpha(WHITE, 0.45))
    pdf.drawString(left, CARD_Y + 7 * mm, f"Ticket {index} of {total}  ·  Issued {event_local(ticket.created_at):%d %b %Y}")


def _draw_stub(pdf: canvas.Canvas, ticket: Ticket) -> None:
    cx = PERF_X + STUB_W / 2
    top = CARD_Y + CARD_H

    pdf.setFillColor(WHITE)
    pdf.rect(PERF_X, CARD_Y, STUB_W, CARD_H, stroke=0, fill=1)

    # "Admit one" + ticket type.
    label = "Admit one"
    pdf.setFillColor(ORANGE_DEEP)
    _tracked(pdf, cx - _tracked_width(label, "Helvetica-Bold", 7, 1.4) / 2, top - PAD - 2 * mm, label, "Helvetica-Bold", 7, 1.4)
    name = ticket.booking_item.ticket_type.name
    size = _fit(name, "Helvetica-Bold", 15, STUB_W - 10 * mm)
    pdf.setFont("Helvetica-Bold", size)
    pdf.setFillColor(INK)
    pdf.drawCentredString(cx, top - PAD - 9 * mm, _ellipsize(name, "Helvetica-Bold", size, STUB_W - 10 * mm))
    start = event_local(ticket.booking.event.start_at)
    pdf.setFont("Helvetica", 8.5)
    pdf.setFillColor(MUTED)
    pdf.drawCentredString(cx, top - PAD - 15 * mm, f"{start:%a %d %b %Y} · {start:%H:%M}")

    # QR code with orange scanner corners.
    qr_size = 40 * mm
    qx, qy = cx - qr_size / 2, CARD_Y + 34 * mm
    image = ImageReader(io.BytesIO(qr.render_png(ticket.qr_token, scale=10)))
    pdf.drawImage(image, qx, qy, qr_size, qr_size)
    pdf.setStrokeColor(ORANGE)
    pdf.setLineWidth(1.6)
    pdf.setLineCap(1)
    g, arm = 2.2 * mm, 6 * mm
    for sx, sy in ((qx - g, qy - g), (qx + qr_size + g, qy - g), (qx - g, qy + qr_size + g), (qx + qr_size + g, qy + qr_size + g)):
        dx = arm if sx < cx else -arm
        dy = arm if sy < qy + qr_size / 2 else -arm
        pdf.line(sx, sy, sx + dx, sy)
        pdf.line(sx, sy, sx, sy + dy)

    # Ticket number and status.
    pdf.setFont("Courier-Bold", 10)
    pdf.setFillColor(INK)
    pdf.drawCentredString(cx, CARD_Y + 26 * mm, ticket.ticket_number)
    text, bg, fg = STATUS_STYLE.get(ticket.status, STATUS_STYLE[TicketStatus.VALID])
    _pill(pdf, cx, CARD_Y + 15 * mm, text, bg, fg, size=7.5, centre=True)

    pdf.setFont("Helvetica", 6.5)
    pdf.setFillColor(MUTED)
    pdf.drawCentredString(cx, CARD_Y + 7 * mm, "Scan at the entrance")


def _draw_perforation(pdf: canvas.Canvas) -> None:
    pdf.saveState()
    pdf.clipPath(_card_shape(pdf), stroke=0, fill=0)
    # Notches cut into the top and bottom edges.
    pdf.setFillColor(PAGE)
    pdf.setStrokeColor(CARD_LINE)
    pdf.setLineWidth(0.6)
    for y in (CARD_Y, CARD_Y + CARD_H):
        pdf.circle(PERF_X, y, NOTCH, stroke=1, fill=1)
    pdf.restoreState()
    # Tear line.
    pdf.setStrokeColor(HexColor("#d4d4d8"))
    pdf.setLineWidth(1)
    pdf.setLineCap(1)
    pdf.setDash(0.1, 2.6 * mm)
    pdf.line(PERF_X, CARD_Y + NOTCH + 2 * mm, PERF_X, CARD_Y + CARD_H - NOTCH - 2 * mm)
    pdf.setDash()


def _draw_stamp(pdf: canvas.Canvas, ticket: Ticket) -> None:
    """Diagonal stamp across tickets that can no longer be used."""
    if ticket.status == TicketStatus.VALID:
        return
    text, _, colour = STATUS_STYLE[ticket.status]
    pdf.saveState()
    pdf.translate(CARD_X + CARD_W / 2, CARD_Y + CARD_H / 2)
    pdf.rotate(18)
    size = 46
    width = _tracked_width(text, "Helvetica-Bold", size, 4)
    pdf.setStrokeColor(_alpha(colour, 0.75))
    pdf.setLineWidth(2.4)
    pdf.roundRect(-width / 2 - 6 * mm, -size * 0.45, width + 12 * mm, size * 1.25, 3 * mm, stroke=1, fill=0)
    pdf.setFillColor(_alpha(colour, 0.75))
    _tracked(pdf, -width / 2, -size * 0.1, text, "Helvetica-Bold", size, 4)
    pdf.restoreState()


def _draw_ticket(pdf: canvas.Canvas, ticket: Ticket, index: int = 1, total: int = 1) -> None:
    _draw_background(pdf)
    pdf.saveState()
    pdf.clipPath(_card_shape(pdf), stroke=0, fill=0)
    pdf.saveState()  # the main part uses translucent colours; keep them out of the stub
    _draw_main(pdf, ticket, index, total)
    pdf.restoreState()
    _draw_stub(pdf, ticket)
    pdf.restoreState()
    pdf.setStrokeColor(CARD_LINE)
    pdf.setLineWidth(0.6)
    pdf.roundRect(CARD_X, CARD_Y, CARD_W, CARD_H, RADIUS, stroke=1, fill=0)
    _draw_perforation(pdf)
    _draw_stamp(pdf, ticket)

    # Footer under the card.
    width, _ = PAGE_SIZE
    pdf.setFont("Helvetica", 7.5)
    pdf.setFillColor(MUTED)
    pdf.drawString(CARD_X + 1 * mm, CARD_Y - 8 * mm, "One entry per ticket. Keep the QR code private: anyone holding it can enter.")
    pdf.drawRightString(width - CARD_X - 1 * mm, CARD_Y - 8 * mm, "Brothers Tickets · e-ticket")


def render_tickets_pdf(tickets: Iterable[Ticket]) -> bytes:
    items: Sequence[Ticket] = list(tickets)
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE_SIZE)
    title = items[0].booking.event.title if items else "E-tickets"
    pdf.setTitle(f"E-tickets · {title}")
    pdf.setAuthor("Brothers Tickets")
    pdf.setSubject("Event e-tickets with QR codes")
    for index, ticket in enumerate(items, start=1):
        _draw_ticket(pdf, ticket, index, len(items))
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def tickets_pdf_response(tickets: Iterable[Ticket], filename: str) -> HttpResponse:
    response = HttpResponse(render_tickets_pdf(tickets), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}.pdf"'
    response["Cache-Control"] = "private, no-store"
    return response
