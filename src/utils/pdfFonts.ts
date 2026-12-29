import regularUrl from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url';
import boldUrl from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url';
import type { PdfFonts } from './pdfReports';

const loadBase64 = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Rapor yazı tipi yüklenemedi.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
};

/** Fetched only when a PDF is requested, so page load is not affected. */
export const loadPdfFonts = async (): Promise<PdfFonts> => {
    const [regular, bold] = await Promise.all([loadBase64(regularUrl), loadBase64(boldUrl)]);
    return { regular, bold };
};
