from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import OrganizationViewSet, DataSourceViewSet, ActivityDataViewSet

router = DefaultRouter()
router.register(r'organizations', OrganizationViewSet)
router.register(r'data-sources', DataSourceViewSet)
router.register(r'activity-data', ActivityDataViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
