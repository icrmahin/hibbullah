/**
 * Per-order PDF invoice generation and sharing.
 *
 * Builds the invoice markup via `src/lib/invoice-html` (pure, testable in Node),
 * then uses expo-print to render it to a PDF file on the device and expo-sharing
 * to offer the user a share/save sheet. Generation is purely client-side, so there
 * are no recurring server costs and no new backend table or RPC.
 *
 * Returns the file URI of the generated PDF. A share-sheet failure is logged
 * and the saved file path is still returned; only a generation failure throws,
 * so the caller can surface an error message.
 */

import { printToFileAsync } from 'expo-print'
import * as Sharing from 'expo-sharing'
import { A4_PRINT_SIZE, buildInvoiceHtml } from './invoice-html'
import type { Order } from '../types/order'

/**
 * Generates the invoice PDF for `order` and offers to share/save it on Android.
 *
 * expo-print writes the rendered HTML to a PDF file in the app cache directory.
 * The share sheet lets the user save the invoice to Files (Android) or another app;
 * if sharing is cancelled or unavailable the file was still written to the cache
 * directory and its URI is returned.
 */
export async function generateAndShareInvoice(order: Order): Promise<string> {
  const html = buildInvoiceHtml(order);

  let fileUri: string;
  try {
    const result = await printToFileAsync({
      html,
      // expo-print interprets width/height as points at 72 ppi, and A4 is
      // 595 x 842 pt. (794 x 1123 would be A4 at 96 dpi and produces an
      // oversized page on which the invoice fills only ~75% of the width.)
      width: A4_PRINT_SIZE.width,
      height: A4_PRINT_SIZE.height,
    });
    fileUri = result.uri;
  } catch (err) {
    throw new Error(
      err instanceof Error ? err.message : 'Could not generate the invoice PDF.',
    );
  }

  if (await Sharing.isAvailableAsync()) {
    try {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/pdf',
        dialogTitle: `Invoice ${order.orderNumber || ''}`,
        UTI: 'com.adobe.pdf',
      });
    } catch (err) {
      // The invoice is already written to the cache. Keep its path for the
      // caller, but record why the share sheet could not be opened.
      console.warn('[invoice] could not open the share sheet:', err instanceof Error ? err.message : err);
    }
  }

  return fileUri;
}
