"""Printable e-ticket documents (PDF, one page per ticket)."""

import io
from collections.abc import Iterable

from django.http import HttpResponse
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A5, landscape
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from . import qr
from .models import Ticket

PAGE_SIZE = landscape(A5)


def _local(dt) -> str:
    return timezone.localtime(dt).strftime("%a %d %b %Y, %H:%M %Z")


def _draw_ticket(pdf: canvas.Canvas, ticket: Ticket) -> None:
    width, height = PAGE_SIZE
    event = ticket.booking.event
    margin = 12 * mm

    pdf.setStrokeColor(colors.HexColor("#1f2937"))
    pdf.setLineWidth(1.5)
    pdf.roundRect(margin / 2, margin / 2, width - margin, height - margin, 6 * mm)

    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(margin, height - margin - 10 * mm, event.title[:48])
    pdf.setFont("Helvetica", 11)
    pdf.setFillColor(colors.HexColor("#4b5563"))
    pdf.drawString(margin, height - margin - 17 * mm, event.venue[:80])
    pdf.drawString(margin, height - margin - 23 * mm, f"Starts: {_local(event.start_at)}")
    pdf.drawString(margin, height - margin - 29 * mm, f"Ends:   {_local(event.end_at)}")

    rows = [
        ("Ticket type", ticket.booking_item.ticket_type.name),
        ("Ticket number", ticket.ticket_number),
        ("Booking reference", ticket.booking.reference),
        ("Ticket holder", ticket.booking.customer_name or "—"),
        ("Status", ticket.get_status_display()),
    ]
    y = height - margin - 42 * mm
    for label, value in rows:
        pdf.setFillColor(colors.HexColor("#6b7280"))
        pdf.setFont("Helvetica", 9)
        pdf.drawString(margin, y, label.upper())
        pdf.setFillColor(colors.black)
        pdf.setFont("Helvetica-Bold", 12)
        pdf.drawString(margin, y - 5 * mm, str(value)[:40])
        y -= 13 * mm

    qr_size = 70 * mm
    qr_image = ImageReader(io.BytesIO(qr.render_png(ticket.qr_token, scale=10)))
    qr_x = width - margin - qr_size
    pdf.drawImage(qr_image, qr_x, (height - qr_size) / 2 + 4 * mm, qr_size, qr_size)
    pdf.setFont("Helvetica", 8)
    pdf.setFillColor(colors.HexColor("#6b7280"))
    pdf.drawCentredString(
        qr_x + qr_size / 2, (height - qr_size) / 2 - 2 * mm, "Present this code at the entrance"
    )


def render_tickets_pdf(tickets: Iterable[Ticket]) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE_SIZE)
    pdf.setTitle("E-tickets")
    for ticket in tickets:
        _draw_ticket(pdf, ticket)
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def tickets_pdf_response(tickets: Iterable[Ticket], filename: str) -> HttpResponse:
    response = HttpResponse(render_tickets_pdf(tickets), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}.pdf"'
    response["Cache-Control"] = "private, no-store"
    return response
