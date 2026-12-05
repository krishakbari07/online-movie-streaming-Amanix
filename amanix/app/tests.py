import urllib.parse
from datetime import date, timedelta
from django.contrib import admin
from django.contrib.auth.models import User as AuthUser
from django.test import TestCase, override_settings
from django.urls import reverse
from .models import (
    Categories,
    Language,
    Movies,
    Payment,
    Playlist,
    Song,
    Subscription,
    User,
    UserSongLike,
)


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class AdminPanelTests(TestCase):
    def setUp(self):
        self.superuser = AuthUser.objects.create_superuser(
            username='admin_test',
            email='admin_test@example.com',
            password='TestPassword123!',
        )
        self.client.force_login(self.superuser)

        self.language = Language.objects.create(
            language_name='Hindi',
            language_code='hi',
            is_active=True,
        )
        self.category = Categories.objects.create(cat_name='Action')
        self.movie = Movies.objects.create(
            movie_name='Test Action Movie',
            movie_description='Test description',
            movie_director='Director A',
            movie_star='Star A',
            movie_rating='8.5',
            movie_duration='120m',
            movie_release_date='2026',
            movie_image='images/test.jpg',
            category=self.category,
            language=self.language,
        )
        self.app_user = User.objects.create(
            nm='Test Viewer',
            email='viewer@example.com',
            password='secret',
        )
        self.sub = Subscription.objects.create(
            sub_name='Gold VIP',
            sub_price='299.00',
            sub_time_limit='30 days',
        )
        self.payment = Payment.objects.create(
            user=self.app_user,
            subscription=self.sub,
            pay_method='UPI',
            sub_price='299.00',
            start_date=date.today(),
            end_date=date.today() + timedelta(days=5),
            payment_status='SUCCESS',
        )
        self.song = Song.objects.create(
            title='Test Song',
            cover_image='songs/covers/test.jpg',
            audio_file='songs/audio/test.mp3',
            language=self.language,
        )
        self.song_like = UserSongLike.objects.create(
            user=self.app_user,
            song=self.song,
        )
        self.playlist = Playlist.objects.create(
            user=self.app_user,
            title='My Favorites',
        )

    def test_dashboard_and_ai_api(self):
        res = self.client.get(reverse('admin:index'))
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'Amanix Spatial Control Center')

        for params in [
            {},
            {'topic': 'revenue'},
            {'topic': 'audit'},
            {'topic': 'feedback'},
            {'topic': 'users'},
            {'q': 'Test Action'},
        ]:
            ai_res = self.client.get(reverse('admin_ai_insights'), params)
            self.assertEqual(ai_res.status_code, 200)
            self.assertTrue(ai_res.json().get('success'))

    def test_all_registered_admin_changelists_add_change_search(self):
        for model in admin.site._registry:
            opts = model._meta
            changelist_url = reverse(f'admin:{opts.app_label}_{opts.model_name}_changelist')
            add_url = reverse(f'admin:{opts.app_label}_{opts.model_name}_add')

            self.assertEqual(self.client.get(changelist_url).status_code, 200, msg=opts.model_name)
            self.assertEqual(self.client.get(add_url).status_code, 200, msg=opts.model_name)
            self.assertEqual(self.client.get(changelist_url + '?q=Test').status_code, 200, msg=f'search {opts.model_name}')

    def test_payment_total_income_rendered(self):
        res = self.client.get(reverse('admin:app_payment_changelist'))
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'Total Income:')
        self.assertContains(res, '299.00')

    def test_user_block_unblock_and_delete_actions(self):
        changelist_url = reverse('admin:app_user_changelist')

        # Intermediate reason page for block_users
        res = self.client.post(changelist_url, {
            'action': 'block_users',
            '_selected_action': [self.app_user.pk],
        })
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'Block Users')

        # Confirm block_users
        res_apply = self.client.post(changelist_url, {
            'action': 'block_users',
            '_selected_action': [self.app_user.pk],
            'reason': 'Policy violation',
            'apply': '1',
        })
        self.assertEqual(res_apply.status_code, 302)
        self.app_user.refresh_from_db()
        self.assertTrue(self.app_user.is_blocked)
        self.assertEqual(self.app_user.block_reason, 'Policy violation')

        # Unblock action
        res_unblock = self.client.post(changelist_url, {
            'action': 'unblock_users',
            '_selected_action': [self.app_user.pk],
        })
        self.assertEqual(res_unblock.status_code, 302)
        self.app_user.refresh_from_db()
        self.assertFalse(self.app_user.is_blocked)

        # Delete with notification
        res_del = self.client.post(changelist_url, {
            'action': 'delete_users_with_notification',
            '_selected_action': [self.app_user.pk],
            'reason': 'Account closed by request',
            'apply': '1',
        })
        self.assertEqual(res_del.status_code, 302)
        self.assertFalse(User.objects.filter(pk=self.app_user.pk).exists())

    def test_autocomplete_endpoints(self):
        for model, ma in admin.site._registry.items():
            opts = model._meta
            for field_name in getattr(ma, 'autocomplete_fields', ()):
                res = self.client.get(reverse('admin:autocomplete'), {
                    'app_label': opts.app_label,
                    'model_name': opts.model_name,
                    'field_name': field_name,
                })
                self.assertEqual(res.status_code, 200, msg=f'{opts.model_name}.{field_name}')

    def test_date_filter_encoded(self):
        qs = urllib.parse.urlencode({'created_at__gte': '2026-01-01 00:00:00+00:00'})
        res = self.client.get(reverse('admin:app_language_changelist') + '?' + qs)
        self.assertEqual(res.status_code, 200)

    def test_health_check_and_public_pages_with_debug_false(self):
        from django.test import Client
        anon = Client()
        with self.settings(DEBUG=False):
            health = anon.get(reverse('health_check'))
            self.assertEqual(health.status_code, 200)
            self.assertEqual(health.json(), {'status': 'ok'})

            for path in ['/', '/movies/', '/webseries/', '/songs/', '/about/', '/contact/', '/privacy_policy/', '/terms/', '/admin/login/']:
                res = anon.get(path, HTTP_HOST='amanix.onrender.com', secure=True)
                self.assertEqual(res.status_code, 200, msg=f'DEBUG=False failed on {path}')

            css_res = anon.get('/static/css/admin_custom.css', HTTP_HOST='amanix.onrender.com', secure=True)
            self.assertEqual(css_res.status_code, 200)

            traversal_res = anon.get('/media/../manage.py', HTTP_HOST='amanix.onrender.com', secure=True)
            self.assertEqual(traversal_res.status_code, 404)

    def test_wsgi_application_loads(self):
        from amanix.wsgi import application
        self.assertIsNotNone(application)

    def test_tigris_s3_storage_pages_with_debug_false(self):
        import importlib
        import os
        from unittest.mock import patch
        from django.conf import settings as django_settings
        from django.test import Client
        import amanix.settings as settings_module

        env = {
            'AWS_ACCESS_KEY_ID': 'tid_test_key',
            'AWS_SECRET_ACCESS_KEY': 'tsec_test_secret',
            'AWS_STORAGE_BUCKET_NAME': 'amanix-media',
            'AWS_S3_ENDPOINT_URL': 'fly.storage.tigris.dev/',
        }
        try:
            with patch.dict(os.environ, env):
                importlib.reload(settings_module)
                self.assertTrue(settings_module.TIGRIS_ENABLED)
                self.assertEqual(settings_module.AWS_ACCESS_KEY_ID, 'tid_test_key')
                self.assertEqual(settings_module.AWS_SECRET_ACCESS_KEY, 'tsec_test_secret')
                self.assertEqual(settings_module.AWS_STORAGE_BUCKET_NAME, 'amanix-media')
                self.assertEqual(settings_module.AWS_S3_ENDPOINT_URL, 'https://fly.storage.tigris.dev')
                self.assertEqual(
                    settings_module.STORAGES['default']['BACKEND'],
                    'storages.backends.s3.S3Storage',
                )
        finally:
            importlib.reload(settings_module)

        anon = Client()
        s3_storages = {
            **django_settings.STORAGES,
            'default': {'BACKEND': 'storages.backends.s3.S3Storage'},
        }
        with self.settings(
            DEBUG=False,
            AWS_ACCESS_KEY_ID='tid_test_key',
            AWS_SECRET_ACCESS_KEY='tsec_test_secret',
            AWS_STORAGE_BUCKET_NAME='amanix-media',
            AWS_S3_ENDPOINT_URL='https://fly.storage.tigris.dev',
            STORAGES=s3_storages,
        ):
            for path in ['/', '/movies/', '/webseries/', '/songs/', '/artists/', '/autocomplete/?q=Test', '/search/?q=Test', '/api/ai-concierge/?q=Test']:
                res = anon.get(path, HTTP_HOST='online-movie-streaming-amanix.onrender.com', secure=True)
                self.assertEqual(res.status_code, 200, msg=f'S3Storage failed on {path}')


class CloudUploadStudioAndMobileTests(TestCase):
    def setUp(self):
        self.staff_user = AuthUser.objects.create_superuser(
            username='studio_admin',
            email='studio@example.com',
            password='AdminPassword123!',
        )
        self.language = Language.objects.create(
            language_name='Hindi',
            language_code='hi',
            is_active=True,
        )
        self.category = Categories.objects.create(cat_name='Action')
        self.app_user = User.objects.create(
            nm='Mobile Viewer',
            email='mobile@example.com',
            password='secret',
        )

    def test_aws_s3_without_endpoint_url_enables_cloud_storage(self):
        import importlib
        import os
        from unittest.mock import patch
        import amanix.settings as settings_module

        env = {
            'AWS_ACCESS_KEY_ID': 'AKIA_TEST_KEY',
            'AWS_SECRET_ACCESS_KEY': 'SECRET_TEST_KEY',
            'AWS_STORAGE_BUCKET_NAME': 'amanix-s3-bucket',
            'AWS_S3_ENDPOINT_URL': '',
            'DEBUG': 'False',
        }
        try:
            with patch.dict(os.environ, env):
                importlib.reload(settings_module)
                self.assertTrue(settings_module.CLOUD_STORAGE_ENABLED)
                self.assertEqual(
                    settings_module.STORAGES['default']['BACKEND'],
                    'storages.backends.s3.S3Storage',
                )
                # Non-Render local DEBUG=False should still allow LAN mobile IP hosts
                self.assertIn('*', settings_module.ALLOWED_HOSTS)
                self.assertFalse(settings_module.SECURE_SSL_REDIRECT)
        finally:
            importlib.reload(settings_module)

    def test_studio_requires_staff_auth(self):
        from django.test import Client
        anon = Client()
        res = anon.get(reverse('studio_upload'))
        self.assertEqual(res.status_code, 302)
        self.assertIn('/admin/login/', res['Location'])

        presign_res = anon.post(
            reverse('studio_presign_upload'),
            data='{"kind":"movie_video","filename":"test.mp4"}',
            content_type='application/json',
        )
        self.assertEqual(presign_res.status_code, 403)

    def test_studio_presign_and_finalize_movie_and_song_cloud_keys(self):
        import json
        from unittest.mock import MagicMock, patch
        from django.conf import settings as django_settings

        self.client.force_login(self.staff_user)

        s3_storages = {
            **django_settings.STORAGES,
            'default': {'BACKEND': 'storages.backends.s3.S3Storage'},
        }
        mock_s3 = MagicMock()
        mock_s3.generate_presigned_url.return_value = 'https://bucket.r2.cloudflarestorage.com/movies/demo_1234.mp4?X-Amz-Signature=abc'

        with self.settings(
            CLOUD_STORAGE_ENABLED=True,
            AWS_ACCESS_KEY_ID='r2_key',
            AWS_SECRET_ACCESS_KEY='r2_secret',
            AWS_STORAGE_BUCKET_NAME='amanix-cloud',
            AWS_S3_ENDPOINT_URL='https://acct.r2.cloudflarestorage.com',
            STORAGES=s3_storages,
        ), patch('app.cloud_storage.get_boto3_s3_client', return_value=mock_s3):
            page = self.client.get(reverse('studio_upload'))
            self.assertEqual(page.status_code, 200)
            self.assertContains(page, 'Cloudflare R2')

            presign = self.client.post(
                reverse('studio_presign_upload'),
                data=json.dumps({
                    'kind': 'movie_video',
                    'filename': 'My Local Movie.mp4',
                    'content_type': 'video/mp4',
                }),
                content_type='application/json',
            )
            self.assertEqual(presign.status_code, 200)
            pdata = presign.json()
            self.assertTrue(pdata['success'])
            self.assertEqual(pdata['mode'], 'presigned')
            self.assertTrue(pdata['object_key'].startswith('movies/'))

            # Reject path traversal object keys
            bad_movie = self.client.post(
                reverse('studio_finalize_upload'),
                data=json.dumps({
                    'media_type': 'movie',
                    'movie_name': 'Bad Key Movie',
                    'movie_description': 'Desc',
                    'movie_director': 'Dir',
                    'movie_star': 'Star',
                    'movie_rating': '8.0',
                    'movie_duration': '120m',
                    'movie_release_date': '2026',
                    'category_id': str(self.category.cat_id),
                    'movie_poster_key': '../etc/passwd',
                }),
                content_type='application/json',
            )
            self.assertEqual(bad_movie.status_code, 400)

            # Valid movie finalize using cloud object keys
            ok_movie = self.client.post(
                reverse('studio_finalize_upload'),
                data=json.dumps({
                    'media_type': 'movie',
                    'movie_name': 'Cloud Action Film',
                    'movie_description': 'Uploaded from local storage directly to cloud.',
                    'movie_director': 'Dir X',
                    'movie_star': 'Star Y',
                    'movie_rating': '9.1',
                    'movie_duration': '2h 10m',
                    'movie_release_date': '2026',
                    'category_id': str(self.category.cat_id),
                    'language_id': str(self.language.language_id),
                    'movie_poster_key': 'images/poster_abc12345.jpg',
                    'movie_video_key': pdata['object_key'],
                }),
                content_type='application/json',
            )
            self.assertEqual(ok_movie.status_code, 200)
            self.assertTrue(ok_movie.json()['success'])
            self.assertEqual(ok_movie.json()['storage'], 'cloud')
            created_movie = Movies.objects.get(movie_name='Cloud Action Film')
            self.assertEqual(created_movie.movie_video.name, pdata['object_key'])

            # Valid song finalize using cloud object keys + auto-created singer
            ok_song = self.client.post(
                reverse('studio_finalize_upload'),
                data=json.dumps({
                    'media_type': 'song',
                    'title': 'Cloud Melody',
                    'duration': '3:30',
                    'language_id': str(self.language.language_id),
                    'new_singers': 'Arijit Singh',
                    'song_cover_key': 'songs/covers/cover_11112222.jpg',
                    'song_audio_key': 'songs/audio/melody_33334444.mp3',
                }),
                content_type='application/json',
            )
            self.assertEqual(ok_song.status_code, 200)
            self.assertTrue(ok_song.json()['success'])
            created_song = Song.objects.get(title='Cloud Melody')
            self.assertEqual(created_song.audio_file.name, 'songs/audio/melody_33334444.mp3')
            self.assertEqual(created_song.singers.first().artist_name, 'Arijit Singh')

    def test_sync_media_to_cloud_command(self):
        import io
        from unittest.mock import MagicMock, patch
        from django.core.management import call_command
        from django.core.management.base import CommandError

        with self.settings(CLOUD_STORAGE_ENABLED=False):
            with self.assertRaises(CommandError):
                call_command('sync_media_to_cloud', '--check')

        mock_s3 = MagicMock()
        out = io.StringIO()
        with self.settings(
            CLOUD_STORAGE_ENABLED=True,
            AWS_ACCESS_KEY_ID='k',
            AWS_SECRET_ACCESS_KEY='s',
            AWS_STORAGE_BUCKET_NAME='amanix-bucket',
            AWS_S3_ENDPOINT_URL='https://fly.storage.tigris.dev',
        ), patch('app.management.commands.sync_media_to_cloud.get_boto3_s3_client', return_value=mock_s3):
            call_command('sync_media_to_cloud', '--check', stdout=out)
            self.assertIn('Connection verified', out.getvalue())

    def test_default_profile_image_uses_static_fallback_and_mobile_pages_render(self):
        session = self.client.session
        session['user_id'] = self.app_user.id
        session['user_name'] = self.app_user.nm
        session['user_email'] = self.app_user.email
        session['is_login'] = True
        session.save()

        res = self.client.get(reverse('index'))
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, '/static/images/logo/usericon.png')
        self.assertNotContains(res, '/media/profile_pics/usericon.png')

        for name in ['movies_list', 'songs_list', 'subscription', 'contact', 'search_movies']:
            page_res = self.client.get(reverse(name))
            self.assertEqual(page_res.status_code, 200, msg=f'Failed on {name}')



