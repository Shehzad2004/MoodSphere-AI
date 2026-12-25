"""Authentication & profile endpoints."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Analysis, PasswordResetToken, User
from app.schemas import (
    DeleteAccountIn,
    ForgotPasswordIn,
    LoginIn,
    MessageOut,
    PasswordChangeIn,
    ProfileUpdateIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    UserOut,
)
from app.services.email import send_password_reset
from app.services.security import (
    create_access_token,
    get_current_user,
    hash_password,
    hash_token,
    new_reset_token,
    verify_password,
)
from app.utils.images import AVATAR_TYPES, decode_image, read_upload

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()


def user_out(user: User, request: Request | None = None) -> UserOut:
    avatar = None
    if user.avatar_path:
        base = str(request.base_url).rstrip("/") if request else ""
        avatar = f"{base}/uploads/{user.avatar_path}"
    return UserOut(
        id=user.id, name=user.name, email=user.email, avatar_url=avatar,
        save_history=user.save_history, created_at=user.created_at,
    )


def _find_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    if _find_by_email(db, body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists.")
    user = User(name=body.name, email=body.email.lower(), password_hash=hash_password(body.password),
                save_history=body.save_history)
    db.add(user)
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_access_token(user.id), user=user_out(user, request))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    user = _find_by_email(db, body.email)
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password.")
    return TokenOut(access_token=create_access_token(user.id), user=user_out(user, request))


@router.post("/logout", response_model=MessageOut)
def logout(_: User = Depends(get_current_user)):
    # Tokens are stateless; the client discards its token. Endpoint exists for a clean API contract.
    return MessageOut(message="Logged out.")


@router.get("/profile", response_model=UserOut)
def profile(request: Request, user: User = Depends(get_current_user)):
    return user_out(user, request)


@router.put("/profile", response_model=UserOut)
def update_profile(body: ProfileUpdateIn, request: Request, user: User = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    if body.email and body.email.lower() != user.email:
        if _find_by_email(db, body.email):
            raise HTTPException(status.HTTP_409_CONFLICT, "That email is already in use.")
        user.email = body.email.lower()
    if body.name is not None:
        user.name = body.name.strip()
    if body.save_history is not None:
        user.save_history = body.save_history
    db.commit()
    db.refresh(user)
    return user_out(user, request)


@router.post("/avatar", response_model=UserOut)
async def upload_avatar(request: Request, file: UploadFile = File(...), user: User = Depends(get_current_user),
                        db: Session = Depends(get_db)):
    data = await read_upload(file, allowed=AVATAR_TYPES, max_mb=2)
    img = decode_image(data)  # validates it's a real image
    import cv2

    h, w = img.shape[:2]
    side = min(h, w)
    img = img[(h - side) // 2:(h - side) // 2 + side, (w - side) // 2:(w - side) // 2 + side]
    img = cv2.resize(img, (256, 256), interpolation=cv2.INTER_AREA)
    avatar_dir = settings.upload_dir / "avatars"
    avatar_dir.mkdir(parents=True, exist_ok=True)
    name = f"avatars/{user.id}_{uuid.uuid4().hex[:10]}.jpg"
    cv2.imwrite(str(settings.upload_dir / name), img, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if user.avatar_path:
        (settings.upload_dir / user.avatar_path).unlink(missing_ok=True)
    user.avatar_path = name
    db.commit()
    return user_out(user, request)


@router.delete("/avatar", response_model=UserOut)
def delete_avatar(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.avatar_path:
        (settings.upload_dir / user.avatar_path).unlink(missing_ok=True)
        user.avatar_path = None
        db.commit()
    return user_out(user, request)


@router.put("/password", response_model=MessageOut)
def change_password(body: PasswordChangeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect.")
    user.password_hash = hash_password(body.new_password)
    db.commit()
    return MessageOut(message="Password updated.")


@router.post("/forgot-password", response_model=MessageOut)
def forgot_password(body: ForgotPasswordIn, db: Session = Depends(get_db)):
    generic = "If an account exists for that email, a reset link has been sent."
    user = _find_by_email(db, body.email)
    if not user:
        return MessageOut(message=generic)  # don't reveal which emails are registered
    raw, hashed = new_reset_token()
    db.add(PasswordResetToken(user_id=user.id, token_hash=hashed,
                              expires_at=datetime.now(timezone.utc) + timedelta(minutes=30)))
    db.commit()
    link = f"{settings.frontend_url.rstrip('/')}/reset-password?token={raw}"
    sent = send_password_reset(user.email, user.name, link)
    # In local development without SMTP, return the link so the flow can be tested end-to-end.
    dev_link = link if (not sent and settings.debug) else None
    return MessageOut(message=generic, dev_reset_url=dev_link)


@router.post("/reset-password", response_model=MessageOut)
def reset_password(body: ResetPasswordIn, db: Session = Depends(get_db)):
    token = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(body.token)))
    now = datetime.now(timezone.utc)
    expires = token.expires_at if token and token.expires_at.tzinfo else (
        token.expires_at.replace(tzinfo=timezone.utc) if token else None)
    if not token or token.used or expires < now:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This reset link is invalid or has expired.")
    token.used = True
    token.user.password_hash = hash_password(body.new_password)
    db.commit()
    return MessageOut(message="Password reset. You can now log in.")


@router.delete("/account", response_model=MessageOut)
def delete_account(body: DeleteAccountIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password is incorrect.")
    if user.avatar_path:
        (settings.upload_dir / user.avatar_path).unlink(missing_ok=True)
    db.query(Analysis).filter(Analysis.user_id == user.id).delete()
    db.delete(user)
    db.commit()
    return MessageOut(message="Your account and all associated data have been deleted.")
