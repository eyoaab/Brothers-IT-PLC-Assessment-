from django.urls import path

from . import views

urlpatterns = [
    path("dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("events/<int:pk>/stats/", views.EventStatisticsView.as_view(), name="event-stats"),
]
