from django.urls import path

from . import views

urlpatterns = [
    path("dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("events/<int:pk>/stats/", views.EventStatisticsView.as_view(), name="event-stats"),
    path("reports/sales/", views.SalesReportView.as_view(), name="report-sales"),
    path("reports/transactions/", views.TransactionReportView.as_view(), name="report-transactions"),
]
