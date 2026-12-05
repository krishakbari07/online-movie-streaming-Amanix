import mimetypes
import os
from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from app.cloud_storage import get_boto3_s3_client, get_storage_status


class Command(BaseCommand):
    help = 'Sync local media/ files (movies, songs, posters, artists) to external cloud storage (R2/Tigris/S3).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='List files that would be uploaded without actually uploading.',
        )
        parser.add_argument(
            '--force',
            action='store_true',
            help='Re-upload files even if they already exist in the cloud bucket with the same size.',
        )
        parser.add_argument(
            '--check',
            action='store_true',
            help='Only check cloud storage configuration and bucket connectivity.',
        )
        parser.add_argument(
            '--prefix',
            type=str,
            default='',
            help='Only sync files whose relative media path starts with this prefix (e.g. movies/ or songs/).',
        )

    def handle(self, *args, **options):
        status = get_storage_status()
        if not status['cloud_enabled']:
            raise CommandError(
                'External cloud storage is not configured. Set AWS_ACCESS_KEY_ID, '
                'AWS_SECRET_ACCESS_KEY, and AWS_STORAGE_BUCKET_NAME (plus AWS_S3_ENDPOINT_URL for R2/Tigris).'
            )

        bucket = status['bucket']
        self.stdout.write(
            self.style.NOTICE(
                f"Cloud Provider: {status['provider']} | Bucket: {bucket} | Endpoint: {status['endpoint'] or 'AWS Default'}"
            )
        )

        client = get_boto3_s3_client()
        try:
            client.head_bucket(Bucket=bucket)
        except Exception as exc:
            raise CommandError(f'Unable to reach bucket "{bucket}": {exc}') from exc

        if options['check']:
            self.stdout.write(self.style.SUCCESS(f'Connection verified for bucket "{bucket}".'))
            return

        media_root = Path(settings.MEDIA_ROOT)
        if not media_root.exists():
            self.stdout.write(self.style.WARNING(f'MEDIA_ROOT does not exist: {media_root}'))
            return

        prefix_filter = (options['prefix'] or '').lstrip('/').replace('\\', '/')
        dry_run = options['dry_run']
        force = options['force']

        uploaded = 0
        skipped = 0
        failed = 0

        for file_path in sorted(media_root.rglob('*')):
            if not file_path.is_file():
                continue
            rel_key = file_path.relative_to(media_root).as_posix()
            if prefix_filter and not rel_key.startswith(prefix_filter):
                continue

            local_size = file_path.stat().st_size
            if not force:
                try:
                    head = client.head_object(Bucket=bucket, Key=rel_key)
                    if head.get('ContentLength') == local_size:
                        skipped += 1
                        continue
                except Exception:
                    pass

            content_type, _ = mimetypes.guess_type(str(file_path))
            content_type = content_type or 'application/octet-stream'

            if dry_run:
                self.stdout.write(f'[DRY-RUN] Would upload: {rel_key} ({local_size} bytes, {content_type})')
                uploaded += 1
                continue

            try:
                client.upload_file(
                    str(file_path),
                    bucket,
                    rel_key,
                    ExtraArgs={'ContentType': content_type},
                )
                uploaded += 1
                self.stdout.write(self.style.SUCCESS(f'Uploaded: {rel_key}'))
            except Exception as exc:
                failed += 1
                self.stderr.write(self.style.ERROR(f'Failed: {rel_key} -> {exc}'))

        summary = f'Sync finished. Uploaded: {uploaded}, Skipped (up-to-date): {skipped}, Failed: {failed}.'
        if failed:
            raise CommandError(summary)
        self.stdout.write(self.style.SUCCESS(summary))
