import os
import uuid
from django.conf import settings
from django.utils.text import get_valid_filename


ALLOWED_UPLOAD_PREFIXES = {
    'movie_poster': 'images/',
    'movie_backdrop': 'images/backdrops/',
    'movie_video': 'movies/',
    'song_cover': 'songs/covers/',
    'song_audio': 'songs/audio/',
}


def detect_cloud_provider(endpoint_url: str | None) -> str:
    """Return a human-readable label for the configured S3-compatible provider."""
    if not endpoint_url:
        return 'AWS S3'
    ep = endpoint_url.lower()
    if 'r2.cloudflarestorage.com' in ep:
        return 'Cloudflare R2'
    if 'tigris.dev' in ep:
        return 'Tigris Object Storage'
    if 'backblazeb2.com' in ep:
        return 'Backblaze B2'
    if 'supabase' in ep:
        return 'Supabase S3 Storage'
    if 'digitaloceanspaces.com' in ep:
        return 'DigitalOcean Spaces'
    return 'S3-Compatible Cloud Storage'


def get_storage_status() -> dict:
    """Return current media storage backend status and Render persistence warning."""
    cloud_enabled = bool(getattr(settings, 'CLOUD_STORAGE_ENABLED', False))
    endpoint = getattr(settings, 'AWS_S3_ENDPOINT_URL', None)
    bucket = getattr(settings, 'AWS_STORAGE_BUCKET_NAME', None)
    custom_domain = getattr(settings, 'AWS_S3_CUSTOM_DOMAIN', None)
    is_render = bool(getattr(settings, 'IS_RENDER', False))
    backend = settings.STORAGES.get('default', {}).get('BACKEND', '')

    return {
        'cloud_enabled': cloud_enabled,
        'backend': backend,
        'provider': detect_cloud_provider(endpoint) if cloud_enabled else 'Local Disk Storage',
        'bucket': bucket,
        'endpoint': endpoint,
        'custom_domain': custom_domain,
        'is_render': is_render,
        'ephemeral_warning': bool(is_render and not cloud_enabled),
    }


def build_safe_object_key(kind: str, filename: str) -> str:
    """Build a collision-free object key under an allow-listed media prefix."""
    prefix = ALLOWED_UPLOAD_PREFIXES.get(kind)
    if not prefix:
        raise ValueError(f'Unsupported upload kind: {kind}')

    base_name = os.path.basename(filename or 'file')
    clean_name = get_valid_filename(base_name) or 'media_file'
    stem, ext = os.path.splitext(clean_name)
    unique_suffix = uuid.uuid4().hex[:8]
    return f'{prefix}{stem}_{unique_suffix}{ext.lower()}'


def is_valid_object_key(kind: str, key: str | None) -> bool:
    """Validate that a client-supplied object key stays within the expected prefix."""
    if not key or not isinstance(key, str):
        return False
    prefix = ALLOWED_UPLOAD_PREFIXES.get(kind)
    if not prefix:
        return False
    normalized = key.lstrip('/')
    if '..' in normalized.split('/'):
        return False
    return normalized.startswith(prefix) and len(normalized) > len(prefix)


def get_boto3_s3_client():
    """Create a configured boto3 S3 client for external cloud object storage."""
    import boto3
    from botocore.config import Config

    client_kwargs = {
        'aws_access_key_id': settings.AWS_ACCESS_KEY_ID,
        'aws_secret_access_key': settings.AWS_SECRET_ACCESS_KEY,
        'region_name': getattr(settings, 'AWS_S3_REGION_NAME', 'auto') or 'auto',
        'config': Config(
            signature_version=getattr(settings, 'AWS_S3_SIGNATURE_VERSION', 's3v4'),
            s3={'addressing_style': getattr(settings, 'AWS_S3_ADDRESSING_STYLE', 'virtual')},
        ),
    }
    endpoint_url = getattr(settings, 'AWS_S3_ENDPOINT_URL', None)
    if endpoint_url:
        client_kwargs['endpoint_url'] = endpoint_url

    return boto3.client('s3', **client_kwargs)


def generate_presigned_put_url(
    kind: str,
    filename: str,
    content_type: str = 'application/octet-stream',
    expires_in: int = 3600,
) -> dict:
    """Generate a presigned PUT URL for direct browser-to-cloud upload."""
    if not getattr(settings, 'CLOUD_STORAGE_ENABLED', False):
        raise RuntimeError('External cloud storage is not configured.')

    object_key = build_safe_object_key(kind, filename)
    safe_content_type = (content_type or 'application/octet-stream').strip() or 'application/octet-stream'
    client = get_boto3_s3_client()
    upload_url = client.generate_presigned_url(
        ClientMethod='put_object',
        Params={
            'Bucket': settings.AWS_STORAGE_BUCKET_NAME,
            'Key': object_key,
            'ContentType': safe_content_type,
        },
        ExpiresIn=expires_in,
        HttpMethod='PUT',
    )
    return {
        'upload_url': upload_url,
        'object_key': object_key,
        'content_type': safe_content_type,
    }
