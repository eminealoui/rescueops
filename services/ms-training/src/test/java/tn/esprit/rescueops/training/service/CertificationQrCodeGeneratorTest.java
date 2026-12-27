package tn.esprit.rescueops.training.service;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.LuminanceSource;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.awt.image.BufferedImage;

import static org.assertj.core.api.Assertions.assertThat;

class CertificationQrCodeGeneratorTest {

    private final CertificationQrCodeGenerator generator = new CertificationQrCodeGenerator();

    @Test
    void leQrCodeDecodeExactementLUrlConfigureeSansParametrePersonnel() throws Exception {
        String url = "https://rescueops.example/verification/certifications/55f15688-13d7-41ca-a136-a9e395fbc43a";

        byte[] png = generator.generate(url);
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
        String decoded = new MultiFormatReader().decode(
                new BinaryBitmap(new HybridBinarizer(new ImageLuminanceSource(image)))).getText();

        assertThat(decoded).isEqualTo(url);
        assertThat(decoded).doesNotContain("token=", "email=", "userId=");
    }

    private static final class ImageLuminanceSource extends LuminanceSource {
        private final byte[] matrix;

        private ImageLuminanceSource(BufferedImage image) {
            super(image.getWidth(), image.getHeight());
            matrix = new byte[image.getWidth() * image.getHeight()];
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    matrix[y * image.getWidth() + x] = (byte) (image.getRGB(x, y) == 0xFF000000 ? 0 : 255);
                }
            }
        }

        @Override
        public byte[] getRow(int y, byte[] row) {
            int width = getWidth();
            if (row == null || row.length < width) {
                row = new byte[width];
            }
            System.arraycopy(matrix, y * width, row, 0, width);
            return row;
        }

        @Override
        public byte[] getMatrix() {
            return matrix.clone();
        }
    }
}
