"""Static data for the demo catalogue loaded by ``seed_demo_data``.

Kept apart from the command so the loader reads as a script and this file as a
list. Modules starting with ``_`` are not registered as management commands.
"""

from apps.events.models import EventCategory as C

# key, email, organization, description, phone, website
ORGANIZERS = [
    (
        "arts",
        "organizer3@demo.test",
        "Lalibela Arts Collective",
        "Theatre, film, poetry and visual arts across Addis Ababa.",
        "+251911223344",
        "https://lalibela-arts.example",
    ),
    (
        "sports",
        "organizer4@demo.test",
        "Rift Valley Sports Club",
        "Runs, rides and tournaments for every level.",
        "+251911556677",
        "https://riftvalley-sports.example",
    ),
    (
        "conf",
        "organizer5@demo.test",
        "Blue Nile Conferences",
        "Business, agriculture and tourism conferences.",
        "+251911889900",
        "https://bluenile-conf.example",
    ),
]

REJECTED_ORGANIZER = ("rejected.organizer@demo.test", "Unverified Promotions")

ATTENDEES = [
    ("Meron", "Alemu"), ("Yonas", "Girma"), ("Selamawit", "Haile"), ("Abel", "Mekonnen"),
    ("Liya", "Kebede"), ("Natnael", "Tadesse"), ("Bethlehem", "Worku"), ("Kaleb", "Assefa"),
    ("Saron", "Desta"), ("Robel", "Negash"), ("Mahlet", "Yohannes"), ("Henok", "Gebre"),
    ("Tsion", "Abebe"), ("Biruk", "Lemma"), ("Hiwot", "Tekle"), ("Eyob", "Fikru"),
    ("Rahel", "Mulugeta"), ("Samuel", "Bekele"), ("Feven", "Tesfaye"), ("Dagim", "Shiferaw"),
]

WALK_IN_NAMES = [
    "Almaz Teshome", "Getachew Kassa", "Tigist Ayele", "Mulugeta Wolde", "Senait Berhe",
    "Fitsum Hailu", "Aster Gebremedhin", "Tewodros Mamo", "Zewditu Abate", "Bereket Taye",
]

PAYOUT_PROVIDERS = {
    "addis_live": ("bank", "Commercial Bank of Ethiopia"),
    "tech_hub": ("bank", "Awash Bank"),
    "arts": ("mobile_money", "telebirr"),
    "sports": ("bank", "Dashen Bank"),
    "conf": ("bank", "Bank of Abyssinia"),
}

# Ticket type: (name, price, quantity, early-bird days or None = sells until the event starts)
# Event: organizer key, title, category, venue, days from now, hours, description, ticket types, status
PUBLISHED, DRAFT, CANCELLED = "published", "draft", "cancelled"

EVENTS = [
    # Addis Live Events
    ("addis_live", "Tizita Unplugged", C.CONCERT, "Jazzamba Lounge, Addis Ababa", 9, 3,
     "An intimate acoustic night of classic tizita ballads.",
     [("Regular", "400.00", 150, None), ("VIP", "1200.00", 30, None)], PUBLISHED),
    ("addis_live", "Addis Afro-Funk Festival", C.CONCERT, "Ghion Hotel Gardens, Addis Ababa", 35, 8,
     "Eight hours of Ethio-funk, Afrobeat and soul on two open-air stages.",
     [("Early Bird", "450.00", 100, 10), ("General", "650.00", 600, None), ("VIP", "2000.00", 80, None)],
     PUBLISHED),
    ("addis_live", "Ethiopian New Year Gala", C.OTHER, "Sheraton Addis, Addis Ababa", 100, 5,
     "Dinner, live music and dancing to welcome the new year.",
     [("Standard", "1500.00", 250, None), ("Premium", "3500.00", 40, None)], PUBLISHED),
    ("addis_live", "Masinko & Krar Evening", C.CONCERT, "National Theatre, Addis Ababa", 18, 3,
     "Traditional strings and voices from across the regions.",
     [("Balcony", "300.00", 120, None), ("Stalls", "550.00", 200, None)], PUBLISHED),
    ("addis_live", "Open Mic Fridays", C.OTHER, "Mama's Kitchen, Addis Ababa", 50, 3,
     "Bring a song, a poem or a joke.",
     [("General", "150.00", 80, None)], DRAFT),
    # Habesha Tech Hub
    ("tech_hub", "Addis AI Meetup", C.CONFERENCE, "iceaddis, Addis Ababa", 12, 3,
     "Lightning talks on machine learning projects built in Ethiopia.",
     [("Community", "100.00", 150, None)], PUBLISHED),
    ("tech_hub", "Mobile Dev Bootcamp", C.WORKSHOP, "Habesha Tech Hub, Bole", 26, 8,
     "A full day building and shipping an Android app.",
     [("Early Bird", "1100.00", 15, 7), ("Participant", "1500.00", 40, None)], PUBLISHED),
    ("tech_hub", "Women in Tech Breakfast", C.CONFERENCE, "Hyatt Regency, Addis Ababa", 40, 3,
     "Stories and networking with women leading tech teams.",
     [("Standard", "600.00", 120, None)], PUBLISHED),
    ("tech_hub", "Fintech Ethiopia Forum", C.CONFERENCE, "Skylight Hotel, Addis Ababa", 75, 9,
     "Regulators, banks and startups on digital payments.",
     [("Delegate", "2500.00", 300, None), ("Startup", "900.00", 100, None)], PUBLISHED),
    ("tech_hub", "Cloud Security Workshop", C.WORKSHOP, "Habesha Tech Hub, Bole", 80, 6,
     "Hands-on hardening of cloud workloads.",
     [("Participant", "1800.00", 30, None)], DRAFT),
    # Lalibela Arts Collective
    ("arts", "Contemporary Art Night", C.OTHER, "Zoma Museum, Addis Ababa", 7, 4,
     "Evening opening of a new exhibition by young Ethiopian artists.",
     [("Entry", "200.00", 300, None)], PUBLISHED),
    ("arts", "Addis Short Film Festival", C.OTHER, "Alliance Ethio-Française, Addis Ababa", 22, 6,
     "Two screening blocks of local short films and a director Q&A.",
     [("Day Pass", "250.00", 200, None), ("Festival Pass", "600.00", 80, None)], PUBLISHED),
    ("arts", "Poetry & Jazz Night", C.CONCERT, "Fendika Cultural Center, Addis Ababa", 15, 3,
     "Amharic poetry read over a live jazz quartet.",
     [("General", "300.00", 120, None)], PUBLISHED),
    ("arts", "Pottery for Beginners", C.WORKSHOP, "Lalibela Arts Studio, Kazanchis", 30, 4,
     "Learn to throw and glaze your first bowl. Materials included.",
     [("Participant", "700.00", 20, None)], PUBLISHED),
    ("arts", "Theatre: The Emperor's Dream", C.OTHER, "Hager Fikir Theatre, Addis Ababa", 48, 3,
     "A new Amharic stage drama in three acts.",
     [("Regular", "350.00", 250, None), ("Front Row", "800.00", 40, None)], PUBLISHED),
    ("arts", "Outdoor Cinema Night", C.OTHER, "Entoto Park, Addis Ababa", 25, 3,
     "Classic Ethiopian films under the stars.",
     [("General", "150.00", 200, None)], CANCELLED),
    # Rift Valley Sports Club
    ("sports", "Entoto Trail Run 21K", C.SPORTS, "Entoto Park, Addis Ababa", 20, 6,
     "A half-marathon trail through the eucalyptus forest.",
     [("Early Bird", "400.00", 150, 7), ("Runner", "550.00", 400, None)], PUBLISHED),
    ("sports", "Addis Cycling Tour", C.SPORTS, "Meskel Square, Addis Ababa", 55, 5,
     "A 60 km group ride around the city with support vehicles.",
     [("Rider", "600.00", 250, None)], PUBLISHED),
    ("sports", "Futsal Cup Final", C.SPORTS, "Addis Ababa Indoor Arena", 11, 3,
     "The season's two best futsal teams face off.",
     [("Stand", "150.00", 800, None), ("Courtside", "600.00", 60, None)], PUBLISHED),
    ("sports", "Yoga in the Park", C.WORKSHOP, "Friendship Park, Addis Ababa", 6, 2,
     "A morning yoga session for all levels. Bring a mat.",
     [("Mat", "200.00", 60, None)], PUBLISHED),
    ("sports", "Hawassa Lake Half Marathon", C.SPORTS, "Lake Hawassa Shore, Hawassa", 90, 6,
     "A flat, fast lakeside course.",
     [("Runner", "500.00", 600, None)], PUBLISHED),
    # Blue Nile Conferences
    ("conf", "Coffee Business Summit", C.CONFERENCE, "UN Conference Centre, Addis Ababa", 45, 8,
     "Exporters, roasters and buyers on the future of Ethiopian coffee.",
     [("Standard", "1800.00", 400, None), ("Exhibitor", "5000.00", 40, None)], PUBLISHED),
    ("conf", "Agritech Expo 2027", C.CONFERENCE, "Millennium Hall, Addis Ababa", 65, 9,
     "Machinery, irrigation and farm software on show.",
     [("Visitor", "300.00", 1000, None), ("Business", "1500.00", 200, None)], PUBLISHED),
    ("conf", "Leadership Masterclass", C.WORKSHOP, "Skylight Hotel, Addis Ababa", 33, 6,
     "A one-day masterclass for new managers.",
     [("Seat", "2200.00", 50, None)], PUBLISHED),
    ("conf", "Tourism & Hospitality Conference", C.CONFERENCE, "Haile Resort, Arba Minch", 110, 10,
     "Growing tourism in southern Ethiopia.",
     [("Delegate", "2000.00", 150, None)], PUBLISHED),
]
