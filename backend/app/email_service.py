from __future__ import annotations

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from typing import Any, Callable, Optional
from urllib.parse import urlencode, urlparse

logger = logging.getLogger(__name__)


def validate_public_origin(raw_origin: str) -> str:
    """
    Validate trusted APP_PUBLIC_ORIGIN so password-reset links never use spoofable
    request headers (`Host`, `X-Forwarded-Host`). Returns normalized origin without
    trailing slash, or empty string if invalid/unconfigured.
    """
    val = (raw_origin or "").strip().rstrip("/")
    if not val:
        return ""
    parsed = urlparse(val)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return ""
    if parsed.path not in ("", "/") or parsed.params or parsed.query or parsed.fragment:
        return ""
    host = (parsed.hostname or "").lower()
    if parsed.scheme == "http" and host not in ("localhost", "127.0.0.1", "::1"):
        # Require HTTPS for non-loopback public origins.
        return ""
    return f"{parsed.scheme}://{parsed.netloc}"


class EmailDeliveryError(Exception):
    """Raised when transactional email delivery is unconfigured or fails."""


class EmailDeliveryService:
    """
    Transactional email delivery over configurable SMTP with an explicit
    in-memory / callback sink hook reserved for isolated automated tests.
    Never logs raw reset tokens or secret URLs.
    """

    def __init__(
        self,
        *,
        smtp_host: str = "",
        smtp_port: int = 587,
        smtp_user: str = "",
        smtp_pass: str = "",
        smtp_from: str = "",
        smtp_security: str = "starttls",
        app_public_origin: str = "",
        timeout_seconds: float = 10.0,
        sink: Optional[Callable[[dict[str, Any]], None]] = None,
    ) -> None:
        self.smtp_host = (smtp_host or "").strip()
        self.smtp_port = int(smtp_port or 587)
        self.smtp_user = (smtp_user or "").strip()
        self.smtp_pass = smtp_pass or ""
        self.smtp_from = (smtp_from or "").strip()
        sec = (smtp_security or "starttls").strip().lower()
        self.smtp_security = sec if sec in ("starttls", "ssl", "none") else "starttls"
        self.app_public_origin = validate_public_origin(app_public_origin)
        self.timeout_seconds = max(2.0, float(timeout_seconds))
        self._sink = sink

    @classmethod
    def from_env(cls, *, sink: Optional[Callable[[dict[str, Any]], None]] = None) -> "EmailDeliveryService":
        raw_port = (os.getenv("SMTP_PORT") or "587").strip()
        try:
            port = int(raw_port)
        except ValueError:
            port = 587
        raw_sec = (os.getenv("SMTP_SECURITY") or "").strip()
        sec = raw_sec if raw_sec else ("ssl" if port == 465 else "starttls")
        return cls(
            smtp_host=os.getenv("SMTP_HOST", ""),
            smtp_port=port,
            smtp_user=os.getenv("SMTP_USER", ""),
            smtp_pass=os.getenv("SMTP_PASS", ""),
            smtp_from=os.getenv("SMTP_FROM", ""),
            smtp_security=sec,
            app_public_origin=os.getenv("APP_PUBLIC_ORIGIN", ""),
            sink=sink,
        )

    def is_configured(self) -> bool:
        if not self.app_public_origin:
            return False
        if self._sink is not None:
            return True
        return bool(self.smtp_host and self.smtp_from and self.smtp_port > 0)

    def build_reset_link(self, raw_token: str) -> str:
        origin = validate_public_origin(self.app_public_origin)
        if not origin:
            raise EmailDeliveryError(
                "APP_PUBLIC_ORIGIN is missing or invalid; refusing to construct an untrusted reset link."
            )
        qs = urlencode({"reset_token": raw_token})
        return f"{origin}/?{qs}"

    def send_password_reset(
        self,
        *,
        to_email: str,
        display_name: str,
        raw_token: str,
        ttl_minutes: int = 15,
    ) -> None:
        if not self.is_configured():
            raise EmailDeliveryError(
                "Password reset email service is not enabled on this server yet."
            )

        reset_link = self.build_reset_link(raw_token)
        recipient_name = (display_name or "").strip() or "Learner"
        subject = "Reset your PDFGPT password"
        text_body = (
            f"Hi {recipient_name},\n\n"
            f"We received a request to reset your PDFGPT password.\n"
            f"Open this single-use link within {ttl_minutes} minutes to set a new password:\n\n"
            f"{reset_link}\n\n"
            f"If you did not request this change, you can safely ignore this email."
        )
        html_body = (
            f"<p>Hi {recipient_name},</p>"
            f"<p>We received a request to reset your <strong>PDFGPT</strong> password.</p>"
            f"<p><a href=\"{reset_link}\">Reset password (valid for {ttl_minutes} minutes)</a></p>"
            f"<p>If you did not request this change, you can safely ignore this email.</p>"
        )

        if self._sink is not None:
            self._sink(
                {
                    "to": to_email,
                    "from": self.smtp_from or "noreply@pdfgpt.test",
                    "subject": subject,
                    "text_body": text_body,
                    "html_body": html_body,
                    "reset_link": reset_link,
                }
            )
            logger.info("Password reset message dispatched to configured test sink.")
            return

        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = self.smtp_from
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        smtp_pass = self.smtp_pass
        if (
            self.smtp_host.lower().endswith("gmail.com")
            and " " in smtp_pass
            and len(smtp_pass.replace(" ", "")) == 16
        ):
            smtp_pass = smtp_pass.replace(" ", "")

        try:
            if self.smtp_security == "ssl":
                ctx = ssl.create_default_context()
                with smtplib.SMTP_SSL(
                    self.smtp_host,
                    self.smtp_port,
                    timeout=self.timeout_seconds,
                    context=ctx,
                ) as server:
                    if self.smtp_user:
                        server.login(self.smtp_user, smtp_pass)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=self.timeout_seconds) as server:
                    server.ehlo()
                    if self.smtp_security == "starttls":
                        ctx = ssl.create_default_context()
                        server.starttls(context=ctx)
                        server.ehlo()
                    if self.smtp_user:
                        server.login(self.smtp_user, smtp_pass)
                    server.send_message(msg)
            logger.info("Password reset email queued for delivery via SMTP.")
        except Exception as exc:
            logger.warning("SMTP password reset delivery failed cleanly: %s", exc.__class__.__name__)
            raise EmailDeliveryError("Could not send password reset email.") from exc
