#!/usr/bin/env bash
set -o errexit

pip install -r requirements.txt
python amanix/manage.py collectstatic --noinput
python amanix/manage.py migrate
