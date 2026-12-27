package tn.esprit.rescueops.training.service;

import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.PdfContentByte;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Génère un certificat A4 paysage en mémoire; les polices Lato sont embarquées dans chaque PDF. */
@Component
public class CertificationPdfGenerator {

    private static final Color NAVY = new Color(11, 47, 64);
    private static final Color TEAL = new Color(23, 105, 138);
    private static final Color MUTED = new Color(77, 96, 106);
    private static final Color PALE = new Color(239, 246, 247);
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.FRENCH);

    private final CertificationQrCodeGenerator qrCodes;
    private final BaseFont regular;
    private final BaseFont bold;

    public CertificationPdfGenerator(CertificationQrCodeGenerator qrCodes) {
        this.qrCodes = qrCodes;
        this.regular = loadFont("fonts/Lato-Regular.ttf");
        this.bold = loadFont("fonts/Lato-Bold.ttf");
    }

    public byte[] generate(CertificationPdfData data) {
        byte[] qr = qrCodes.generate(data.verificationUrl());
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4.rotate(), 48, 48, 34, 38);
        try {
            PdfWriter writer = PdfWriter.getInstance(document, output);
            document.open();
            drawFrame(writer, document);

            PdfPTable header = new PdfPTable(new float[]{1.15f, 3.85f});
            header.setWidthPercentage(100);
            header.setSpacingAfter(25);
            PdfPCell brand = cell(new Phrase("RESCUEOPS", font(bold, 18, NAVY)), PALE, 15);
            brand.setVerticalAlignment(Element.ALIGN_MIDDLE);
            header.addCell(brand);
            PdfPCell heading = cell(new Phrase("CERTIFICAT DE RÉUSSITE", font(bold, 23, Color.WHITE)), NAVY, 15);
            heading.setHorizontalAlignment(Element.ALIGN_RIGHT);
            heading.setVerticalAlignment(Element.ALIGN_MIDDLE);
            header.addCell(heading);
            document.add(header);

            Paragraph eyebrow = paragraph("FORMATION · CERTIFICATION", font(bold, 9, TEAL), Element.ALIGN_CENTER);
            eyebrow.setSpacingAfter(10);
            document.add(eyebrow);
            Paragraph title = paragraph("Certificat de réussite", font(bold, 25, NAVY), Element.ALIGN_CENTER);
            title.setSpacingAfter(13);
            document.add(title);
            document.add(paragraph("Décerné à", font(regular, 12, MUTED), Element.ALIGN_CENTER));

            Paragraph holder = paragraph(data.titulaire(), font(bold, 28, NAVY), Element.ALIGN_CENTER);
            holder.setSpacingBefore(6);
            holder.setSpacingAfter(8);
            document.add(holder);
            document.add(paragraph("pour la réussite de la formation", font(regular, 12, MUTED), Element.ALIGN_CENTER));

            Paragraph formation = paragraph(data.formation(), font(bold, 17, TEAL), Element.ALIGN_CENTER);
            formation.setSpacingBefore(8);
            formation.setSpacingAfter(21);
            document.add(formation);

            PdfPTable details = new PdfPTable(new float[]{3.3f, 1.2f});
            details.setWidthPercentage(100);
            details.setSpacingBefore(4);
            PdfPCell dates = cell(new Phrase("", font(regular, 10, NAVY)), PALE, 14);
            dates.addElement(paragraph("DÉLIVRÉ LE", font(bold, 8, MUTED), Element.ALIGN_LEFT));
            dates.addElement(paragraph(formatIssued(data), font(bold, 13, NAVY), Element.ALIGN_LEFT));
            Paragraph expiry = paragraph("VALIDE JUSQU'AU  ·  " + DATE.format(data.valideJusquAu()),
                    font(regular, 10, NAVY), Element.ALIGN_LEFT);
            expiry.setSpacingBefore(9);
            dates.addElement(expiry);
            dates.addElement(paragraph(data.aujourdHuiUtc().isAfter(data.valideJusquAu())
                            ? "STATUT : EXPIRÉE" : "STATUT : VALIDE",
                    font(bold, 9, data.aujourdHuiUtc().isAfter(data.valideJusquAu()) ? MUTED : TEAL),
                    Element.ALIGN_LEFT));
            details.addCell(dates);

            PdfPCell qrCell = new PdfPCell();
            qrCell.setBorder(Rectangle.NO_BORDER);
            qrCell.setPadding(5);
            qrCell.setHorizontalAlignment(Element.ALIGN_CENTER);
            qrCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            Image qrImage = Image.getInstance(qr);
            qrImage.scaleToFit(112, 112);
            qrCell.addElement(qrImage);
            qrCell.addElement(paragraph("VÉRIFICATION AUTHENTIFIÉE", font(bold, 7, TEAL), Element.ALIGN_CENTER));
            details.addCell(qrCell);
            document.add(details);

            Paragraph serial = paragraph("N° DE CERTIFICAT  " + data.certificationId(), font(regular, 8, MUTED),
                    Element.ALIGN_CENTER);
            serial.setSpacingBefore(14);
            document.add(serial);
            document.close();
            return output.toByteArray();
        } catch (DocumentException | IOException failure) {
            if (document.isOpen()) {
                document.close();
            }
            throw new IllegalStateException("Impossible de générer le certificat PDF.", failure);
        }
    }

    private static String formatIssued(CertificationPdfData data) {
        return DATE.format(data.dateDelivrance().atZone(ZoneOffset.UTC).toLocalDate());
    }

    private static void drawFrame(PdfWriter writer, Document document) {
        Rectangle page = document.getPageSize();
        PdfContentByte canvas = writer.getDirectContentUnder();
        canvas.saveState();
        canvas.setLineWidth(1.4f);
        canvas.setColorStroke(TEAL);
        canvas.rectangle(23, 23, page.getWidth() - 46, page.getHeight() - 46);
        canvas.stroke();
        canvas.setColorFill(TEAL);
        canvas.rectangle(23, 23, 5, page.getHeight() - 46);
        canvas.fill();
        canvas.restoreState();
    }

    private static PdfPCell cell(Phrase phrase, Color background, float padding) {
        PdfPCell cell = new PdfPCell(phrase);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setBackgroundColor(background);
        cell.setPadding(padding);
        return cell;
    }

    private static Paragraph paragraph(String text, Font font, int alignment) {
        Paragraph paragraph = new Paragraph(text, font);
        paragraph.setAlignment(alignment);
        paragraph.setLeading(font.getSize() * 1.45f);
        return paragraph;
    }

    private Font font(BaseFont base, float size, Color color) {
        return new Font(base, size, Font.NORMAL, color);
    }

    private static BaseFont loadFont(String location) {
        try {
            ClassPathResource resource = new ClassPathResource(location);
            try (var input = resource.getInputStream()) {
                return BaseFont.createFont(location, BaseFont.IDENTITY_H, BaseFont.EMBEDDED,
                        true, input.readAllBytes(), null);
            }
        } catch (DocumentException | IOException failure) {
            throw new IllegalStateException("Police de certificat indisponible : " + location, failure);
        }
    }
}
