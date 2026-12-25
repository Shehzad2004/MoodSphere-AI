"""Minimal email sender for password-reset links (SMTP). Logs the link when SMTP isn't configured."""
from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from app.config import get_settings

log = logging.getLogger("moodsphere.email")
settings = get_settings()


def send_password_reset(to_email: str, name: str, link: str) -> bool:
    """Returns True if an email was actually sent."""
    if not settings.smtp_host:
        log.warning("SMTP not configured — password reset link for %s: %s", to_email, link)
        print(f"\n[MoodSphere] Password reset link for {to_email}:\n{link}\n", flush=True)
        return False
    msg = EmailMessage()
    msg["Subject"] = "Reset your MoodSphere AI password"
    msg["From"] = settings.smtp_from
    msg["To"] = to_email
    msg.set_content(
        f"Hi {name},\n\nUse this link to reset your MoodSphere AI password (valid for 30 minutes):\n{link}\n\n"
        "If you didn't request this, you can ignore this email.\n"
    )
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as s:
            s.starttls()
            if settings.smtp_user:
                s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
        return True
    except Exception as exc:  # noqa: BLE001
        log.error("Failed to send reset email: %s", exc)
        return False
