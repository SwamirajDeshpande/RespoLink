from django.urls import path

from . import views

urlpatterns = [
    path("routes/shortest", views.shortest_route),
    path("graph", views.graph),
    path("graph/reset", views.reset_graph),
    path("locations", views.locations),
    path("locations/<str:location_id>", views.location_detail),
    path("roads", views.roads),
    path("roads/<int:road_id>", views.road_detail),
]
