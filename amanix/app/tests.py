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


