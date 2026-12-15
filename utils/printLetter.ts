import { toJpeg, toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import JSZip from 'jszip';

// Wait until all <img> elements inside a DOM container finish loading & decoding
async function waitForImages(container: ParentNode, timeoutMs: number = 10000): Promise<void> {
    const imgs = Array.from(container.querySelectorAll('img'));
    if (imgs.length === 0) return;

    await Promise.all(
        imgs.map(img => new Promise<void>(resolve => {
            if (img.complete) {
                if (img.naturalWidth > 0 && typeof img.decode === 'function') {
                    img.decode().catch(() => undefined).finally(() => resolve());
                } else {
                    resolve();
                }
                return;
            }

            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                img.removeEventListener('load', onLoad);
                img.removeEventListener('error', finish);
                resolve();
            };

            const onLoad = () => {
                if (typeof img.decode === 'function') {
                    img.decode().catch(() => undefined).finally(finish);
                } else {
                    finish();
                }
            };

            const timer = setTimeout(finish, timeoutMs);
            img.addEventListener('load', onLoad, { once: true });
            img.addEventListener('error', finish, { once: true });
        }))
    );
}

// Temporarily inline & downscale external /api/odk/image photos into lightweight JPEG data URLs
// so html-to-image captures crisply at high speed without re-fetching 4MB camera photos from ODK Central.
async function inlineExternalImagesForCapture(el: HTMLElement): Promise<() => void> {
    const imgs = Array.from(el.querySelectorAll('img'));
    const restorations: Array<{ img: HTMLImageElement; originalSrc: string }> = [];

    for (const img of imgs) {
        const src = img.getAttribute('src') || '';
        if (!src || src.startsWith('data:')) continue;
        if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) continue;

        try {
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
            const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
            const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);

            const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
            restorations.push({ img, originalSrc: src });
            img.setAttribute('src', dataUrl);
        } catch (err) {
            console.warn('Could not inline image for capture, keeping original src:', err);
        }
    }

    return () => {
        for (const { img, originalSrc } of restorations) {
            img.setAttribute('src', originalSrc);
        }
    };
}

// Helper to render an A4 DOM element into a crisp, compressed JPEG data URL (< 450KB per page)
async function captureOptimizedA4DataUrl(el: HTMLElement): Promise<string> {
    await waitForImages(el, 10000);
    const restoreImages = await inlineExternalImagesForCapture(el);
    try {
        // Wait one animation frame for swapped data URLs to paint cleanly
        await new Promise<void>(r => requestAnimationFrame(() => r()));

        // PixelRatio 1.5 gives ~1191x1685 px resolution (crisp 150 DPI)
        return await toJpeg(el, {
            quality: 0.84,
            pixelRatio: 1.5,
            width: 794,
            height: 1123,
            backgroundColor: '#ffffff',
            cacheBust: false
        });
    } catch (err) {
        console.warn("JPEG capture fallback to PNG:", err);
        return await toPng(el, {
            quality: 0.82,
            pixelRatio: 1.5,
            width: 794,
            height: 1123,
            backgroundColor: '#ffffff',
            cacheBust: false
        });
    } finally {
        restoreImages();
    }
}

// Utility to directly download a single A4 Letterhead as an optimized 1-page PDF
export async function downloadA4LetterPdf(elementId: string, filename: string = 'acknowledgement_letter.pdf'): Promise<boolean> {
    const el = document.getElementById(elementId);
    if (!el) {
        printA4Letter(elementId);
        return false;
    }
    try {
        const dataUrl = await captureOptimizedA4DataUrl(el);
        const pdf = new jsPDF({
            orientation: 'p',
            unit: 'mm',
            format: 'a4',
            compress: true
        });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const format = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        pdf.addImage(dataUrl, format, 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
        const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
        pdf.save(safeName);
        return true;
    } catch (err) {
        console.warn("Direct PDF generation fallback to print:", err);
        printA4Letter(elementId);
        return false;
    }
}

// Utility to batch download multiple letters as a single combined multi-page A4 PDF (strictly 1 page per letter)
export async function downloadCombinedA4LettersPdf(
    elementIds: string[],
    filename: string = 'combined_acknowledgements.pdf',
    onProgress?: (current: number, total: number) => void
): Promise<boolean> {
    if (!elementIds || elementIds.length === 0) return false;
    try {
        const pdf = new jsPDF({
            orientation: 'p',
            unit: 'mm',
            format: 'a4',
            compress: true
        });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();

        let addedPages = 0;
        for (let i = 0; i < elementIds.length; i++) {
            const id = elementIds[i];
            const el = document.getElementById(id);
            if (!el) continue;

            const dataUrl = await captureOptimizedA4DataUrl(el);
            if (addedPages > 0) {
                pdf.addPage('a4', 'p');
            }
            const format = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
            pdf.addImage(dataUrl, format, 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
            addedPages++;
            if (onProgress) {
                onProgress(i + 1, elementIds.length);
            }
        }

        if (addedPages === 0) return false;
        const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
        pdf.save(safeName);
        return true;
    } catch (err) {
        console.error("Failed to generate combined PDF:", err);
        return false;
    }
}

// Utility to batch download multiple letters as individual 1-page PDFs inside a ZIP archive
export async function downloadZipA4LettersPdf(
    items: { id: string; filename: string }[],
    zipFilename: string = 'acknowledgement_letters.zip',
    onProgress?: (current: number, total: number) => void
): Promise<boolean> {
    if (!items || items.length === 0) return false;
    try {
        const zip = new JSZip();
        let addedCount = 0;

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const el = document.getElementById(item.id);
            if (!el) continue;

            const dataUrl = await captureOptimizedA4DataUrl(el);
            const pdf = new jsPDF({
                orientation: 'p',
                unit: 'mm',
                format: 'a4',
                compress: true
            });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const format = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
            pdf.addImage(dataUrl, format, 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
            const pdfBlob = pdf.output('blob');

            const safeFilename = item.filename.endsWith('.pdf') ? item.filename : `${item.filename}.pdf`;
            zip.file(safeFilename, pdfBlob);
            addedCount++;

            if (onProgress) {
                onProgress(i + 1, items.length);
            }
        }

        if (addedCount === 0) return false;

        const zipBlob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
        });
        const safeZipName = zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`;

        const link = document.createElement('a');
        link.href = URL.createObjectURL(zipBlob);
        link.download = safeZipName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        return true;
    } catch (err) {
        console.error("Failed to generate zip archive:", err);
        return false;
    }
}

// Utility to print multiple A4 Letterheads in one print job with exact 1-page-per-letter breaks
export function printMultipleA4Letters(elementIds: string[]) {
    if (!elementIds || elementIds.length === 0) return;

    const oldIframe = document.getElementById("letterhead-print-iframe");
    if (oldIframe) {
        oldIframe.remove();
    }

    const iframe = document.createElement("iframe");
    iframe.id = "letterhead-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.top = "-9999px";
    iframe.style.left = "-9999px";
    iframe.style.width = "210mm";
    iframe.style.height = "297mm";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
        window.print();
        return;
    }

    const headStyles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
        .map(tag => tag.outerHTML)
        .join("\n");

    const sheetsHtml = elementIds.map(id => {
        const el = document.getElementById(id);
        if (!el) return '';
        return `
            <div class="a4-print-page" style="page-break-after: always; break-after: page; page-break-inside: avoid; break-inside: avoid; width: 210mm; height: 297mm; min-height: 297mm; max-height: 297mm; overflow: hidden; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; background: white; margin: 0 auto;">
                ${el.innerHTML}
            </div>
        `;
    }).join("\n");

    doc.open();
    doc.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8" />
            <base href="${window.location.origin}/" />
            <title>Batch Official Telugu Acknowledgement Letters</title>
            ${headStyles}
            <style>
                @page {
                    size: A4 portrait;
                    margin: 0mm;
                }
                html, body {
                    margin: 0 !important;
                    padding: 0 !important;
                    background: white !important;
                    width: 210mm !important;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                @media print {
                    html, body {
                        margin: 0 !important;
                        padding: 0 !important;
                        background: white !important;
                        width: 210mm !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .a4-print-page {
                        page-break-after: always !important;
                        break-after: page !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                        width: 210mm !important;
                        height: 297mm !important;
                        min-height: 297mm !important;
                        max-height: 297mm !important;
                        overflow: hidden !important;
                        box-sizing: border-box !important;
                    }
                    .a4-print-page:last-child {
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                    }
                }
            </style>
        </head>
        <body>
            ${sheetsHtml}
        </body>
        </html>
    `);
    doc.close();

    waitForImages(doc, 8000).finally(() => {
        setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
        }, 200);
    });
}

// Utility to print a single official A4 Letterhead strictly onto 1 page with guaranteed images
export function printA4Letter(elementId: string) {
    const el = document.getElementById(elementId);
    if (!el) {
        window.print();
        return;
    }

    const oldIframe = document.getElementById("letterhead-print-iframe");
    if (oldIframe) {
        oldIframe.remove();
    }

    const iframe = document.createElement("iframe");
    iframe.id = "letterhead-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.top = "-9999px";
    iframe.style.left = "-9999px";
    iframe.style.width = "210mm";
    iframe.style.height = "297mm";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
        window.print();
        return;
    }

    const headStyles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
        .map(tag => tag.outerHTML)
        .join("\n");

    doc.open();
    doc.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8" />
            <base href="${window.location.origin}/" />
            <title>Official Telugu Acknowledgement Letterhead</title>
            ${headStyles}
            <style>
                @page {
                    size: A4 portrait;
                    margin: 0mm;
                }
                html, body {
                    margin: 0 !important;
                    padding: 0 !important;
                    background: white !important;
                    width: 210mm !important;
                    height: 297mm !important;
                    max-height: 297mm !important;
                    overflow: hidden !important;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                @media print {
                    html, body {
                        margin: 0 !important;
                        padding: 0 !important;
                        background: white !important;
                        width: 210mm !important;
                        height: 297mm !important;
                        max-height: 297mm !important;
                        overflow: hidden !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .a4-print-page {
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                        width: 210mm !important;
                        height: 297mm !important;
                        min-height: 297mm !important;
                        max-height: 297mm !important;
                        overflow: hidden !important;
                        box-sizing: border-box !important;
                    }
                }
            </style>
        </head>
        <body style="margin: 0; padding: 0; background: white; width: 210mm; height: 297mm; overflow: hidden;">
            <div class="a4-print-page" style="width: 210mm; height: 297mm; min-height: 297mm; max-height: 297mm; overflow: hidden; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; background: white; margin: 0 auto;">
                ${el.innerHTML}
            </div>
        </body>
        </html>
    `);
    doc.close();

    waitForImages(doc, 8000).finally(() => {
        setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
        }, 200);
    });
}
