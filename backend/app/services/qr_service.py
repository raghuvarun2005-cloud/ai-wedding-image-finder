"""Wedding QR code generation service using qrcode + Pillow."""

import io
import qrcode
from qrcode.constants import ERROR_CORRECT_H


def generate_qr_png(url: str, box_size: int = 12, border: int = 3) -> bytes:
    """Generate a crisp high-resolution QR code PNG styled for wedding print cards."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_H,
        box_size=box_size,
        border=border,
    )
    qr.add_data(url)
    qr.make(fit=True)

    # Rich charcoal-espresso ink on warm ivory background for luxury print appeal + great scan contrast
    img = qr.make_image(fill_color="#231F1A", back_color="#FCFBF7")
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return buffer.getvalue()
