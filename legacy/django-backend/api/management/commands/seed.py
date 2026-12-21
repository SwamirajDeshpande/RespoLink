from django.conf import settings
from django.core.management.base import BaseCommand

from api.db.engine import configure, session_scope
from api.db.seed_data import SEED_LOCATIONS, SEED_ROADS, seed_database


class Command(BaseCommand):
    help = "Create the tables and (re)load the fictional demo road network."

    def handle(self, *args, **options):
        configure(settings.DATABASE_URL)
        with session_scope() as session:
            seed_database(session)
        self.stdout.write(self.style.SUCCESS(
            f"Seeded {len(SEED_LOCATIONS)} locations and {len(SEED_ROADS)} roads "
            f"into {settings.DATABASE_URL}"
        ))
