package tn.esprit.rescueops.training.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.EnumMap;
import java.util.Map;

@Component
public class CertificationQrCodeGenerator {

    private static final int SIZE = 480;

    public byte[] generate(String verificationUrl) {
        if (verificationUrl == null || verificationUrl.isBlank()) {
            throw new IllegalArgumentException("L'URL de vérification est obligatoire.");
        }

        Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
        hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.H);
        hints.put(EncodeHintType.MARGIN, 3);
        hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
        try {
            var matrix = new QRCodeWriter().encode(verificationUrl, BarcodeFormat.QR_CODE, SIZE, SIZE, hints);
            BufferedImage image = new BufferedImage(matrix.getWidth(), matrix.getHeight(), BufferedImage.TYPE_BYTE_BINARY);
            for (int y = 0; y < matrix.getHeight(); y++) {
                for (int x = 0; x < matrix.getWidth(); x++) {
                    image.setRGB(x, y, matrix.get(x, y) ? 0xFF000000 : 0xFFFFFFFF);
                }
            }
            try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                if (!ImageIO.write(image, "PNG", output)) {
                    throw new IllegalStateException("Aucun encodeur PNG n'est disponible.");
                }
                return output.toByteArray();
            }
        } catch (WriterException | IOException failure) {
            throw new IllegalStateException("Impossible de générer le QR code du certificat.", failure);
        }
    }
}
