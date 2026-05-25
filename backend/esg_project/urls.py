from django.contrib import admin
from django.urls import path, include, re_path
from django.http import HttpResponse
from django.conf import settings
import os

def serve_react(request):
    path_to_index = os.path.join(settings.STATIC_ROOT, 'index.html')
    # If not collected yet, check fallback directories
    if not os.path.exists(path_to_index):
        path_to_index = os.path.join(settings.BASE_DIR, 'static', 'index.html')
    
    try:
        with open(path_to_index, 'r', encoding='utf-8') as f:
            return HttpResponse(f.read(), content_type='text/html')
    except IOError:
        return HttpResponse(
            "Breathe ESG App: React static index.html not found. "
            "Please build the frontend and run collectstatic first.", 
            status=404
        )

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('api.urls')),
    # Serve React SPA for all other routes to support React Router / frontend routing
    re_path(r'^.*$', serve_react),
]
