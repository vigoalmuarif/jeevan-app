import { ref } from 'vue'
import QRCode from 'qrcode'
import { toast } from 'vue-sonner'
import type { CashierShift, CashierShiftSummary, SalesTransaction } from '@/modules/sales/types/sales.types'
import type {
  LocalPrinterMode,
  LocalPrinterSettings,
  PrintPaperSize,
  ResolvedPrintTemplate,
} from '@/modules/settings/types/print-template.types'
import {
  buildKitchenTicketEscPos,
  buildShiftReportEscPos,
  buildTestPrintEscPos,
  buildThermalReceiptEscPos,
} from './escpos-builder'
import {
  renderInvoiceA5Html,
  renderKitchenTicketHtml,
  renderShiftReportHtml,
  renderTestPrintHtml,
  renderThermalReceiptHtml,
} from './html-renderer'
import {
  connectSerialPrinter,
  connectUsbPrinter,
  hasActiveSerialConnection,
  hasActiveUsbConnection,
  isWebSerialSupported,
  isWebUsbSupported,
  loadLocalPrinterSettings,
  pingLocalPrintBridge,
  printHtmlViaIframe,
  saveLocalPrinterSettings,
  sendEscPosViaSerial,
  sendEscPosViaUsb,
  sendToLocalPrintBridge,
} from './printer-adapters'

const localSettingsState = ref<LocalPrinterSettings>(loadLocalPrinterSettings())
const printing = ref(false)

export interface PrintTransactionOptions {
  isReprint?: boolean
  overridePaperSize?: PrintPaperSize
  overrideMode?: LocalPrinterMode
  branchAddress?: string | null
  branchPhone?: string | null
  silentFallbackToast?: boolean
}

export function usePrintEngine() {
  function updateLocalSettings(patch: Partial<LocalPrinterSettings>) {
    localSettingsState.value = {
      ...localSettingsState.value,
      ...patch,
    }
    saveLocalPrinterSettings(localSettingsState.value)
  }

  function resolveEffectivePaperSize(
    resolved: ResolvedPrintTemplate | null,
    overridePaperSize?: PrintPaperSize,
  ): PrintPaperSize {
    if (overridePaperSize) return overridePaperSize
    if (localSettingsState.value.paper_override !== 'inherit') {
      return localSettingsState.value.paper_override
    }
    return resolved?.paper_size ?? '80mm'
  }

  function shouldAutoPrintReceipt(resolved: ResolvedPrintTemplate | null): boolean {
    const local = localSettingsState.value
    if (local.mode === 'manual_preview') return false
    if (local.auto_print_override === 'always_off') return false
    if (local.auto_print_override === 'always_on') return true
    return resolved?.config.behavior.auto_print ?? true
  }

  function shouldAutoPrintKot(resolvedReceipt: ResolvedPrintTemplate | null): boolean {
    const local = localSettingsState.value
    if (local.mode === 'manual_preview') return false
    if (local.auto_print_override === 'always_off') return false
    return resolvedReceipt?.config.behavior.auto_print_kot ?? false
  }

  async function dispatchThermalJob(params: {
    mode: LocalPrinterMode
    escposBytes: Uint8Array
    html: string
    copies: number
    jobType: 'receipt' | 'kot' | 'test'
    bridgePrinterName?: string
  }): Promise<void> {
    const local = localSettingsState.value

    if (params.mode === 'web_serial') {
      for (let i = 0; i < params.copies; i++) {
        await sendEscPosViaSerial(params.escposBytes, local.serial_baud_rate)
      }
      return
    }

    if (params.mode === 'web_usb') {
      for (let i = 0; i < params.copies; i++) {
        await sendEscPosViaUsb(params.escposBytes)
      }
      return
    }

    if (params.mode === 'local_bridge') {
      await sendToLocalPrintBridge({
        bridgeUrl: local.bridge_url,
        printerName: params.bridgePrinterName,
        escposBytes: params.escposBytes,
        html: params.html,
        copies: params.copies,
        jobType: params.jobType,
      })
      return
    }

    await printHtmlViaIframe(params.html, params.copies)
  }

  async function printTransaction(
    tx: SalesTransaction,
    resolved: ResolvedPrintTemplate | null,
    options: PrintTransactionOptions = {},
  ): Promise<boolean> {
    printing.value = true
    try {
      const local = localSettingsState.value
      const mode = options.overrideMode ?? local.mode
      const paperSize = resolveEffectivePaperSize(resolved, options.overridePaperSize)
      const copies = options.isReprint ? 1 : (resolved?.config.behavior.copies ?? 1)
      const isThermal = paperSize === '58mm' || paperSize === '80mm'

      let qrDataUrl: string | null = null
      if (resolved?.config.display.show_qr && tx.transaction_number) {
        try {
          qrDataUrl = await QRCode.toDataURL(tx.transaction_number, {
            width: 120,
            margin: 1,
            errorCorrectionLevel: 'M',
          })
        } catch {
          qrDataUrl = null
        }
      }

      const html = isThermal
        ? renderThermalReceiptHtml(tx, resolved, {
            paperSize,
            isReprint: options.isReprint,
            branchAddress: options.branchAddress,
            branchPhone: options.branchPhone,
            qrDataUrl,
          })
        : renderInvoiceA5Html(tx, resolved, {
            paperSize,
            isReprint: options.isReprint,
            branchAddress: options.branchAddress,
            branchPhone: options.branchPhone,
            qrDataUrl,
          })

      // Non-thermal (A5/A4) always uses HTML iframe or Local Bridge HTML
      if (!isThermal) {
        if (mode === 'local_bridge') {
          try {
            await sendToLocalPrintBridge({
              bridgeUrl: local.bridge_url,
              printerName: local.bridge_receipt_printer,
              html,
              copies,
              jobType: 'invoice',
            })
            return true
          } catch (err) {
            if (!options.silentFallbackToast) {
              toast.warning(
                err instanceof Error
                  ? `${err.message} Dialihkan ke cetak browser.`
                  : 'Local Print Bridge tidak merespons. Dialihkan ke cetak browser.',
              )
            }
          }
        }
        await printHtmlViaIframe(html, copies)
        return true
      }

      const thermalWidth: '58mm' | '80mm' = paperSize === '58mm' ? '58mm' : '80mm'
      const openDrawer = Boolean(
        local.open_cash_drawer_local && (resolved?.config.behavior.open_cash_drawer ?? true),
      )
      const escposBytes = buildThermalReceiptEscPos(tx, resolved, {
        paperWidth: thermalWidth,
        isReprint: options.isReprint,
        openCashDrawer: openDrawer,
        autoCut: resolved?.config.behavior.auto_cut ?? true,
      })

      try {
        await dispatchThermalJob({
          mode: mode === 'manual_preview' ? 'browser_iframe' : mode,
          escposBytes,
          html,
          copies,
          jobType: 'receipt',
          bridgePrinterName: local.bridge_receipt_printer,
        })
        return true
      } catch (err) {
        // Auto-fallback to browser_iframe if Mode 2/3 fails so cashier never stalls
        if (mode !== 'browser_iframe' && mode !== 'manual_preview') {
          if (!options.silentFallbackToast) {
            toast.warning(
              err instanceof Error
                ? `${err.message} Dialihkan ke cetak browser.`
                : 'Printer langsung gagal merespons. Dialihkan ke cetak browser.',
            )
          }
          await printHtmlViaIframe(html, copies)
          return true
        }
        throw err
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencetak struk transaksi.')
      return false
    } finally {
      printing.value = false
    }
  }

  async function printKitchenTicket(
    tx: SalesTransaction,
    resolvedKot: ResolvedPrintTemplate | null,
    options: { overridePaperSize?: '58mm' | '80mm' } = {},
  ): Promise<boolean> {
    printing.value = true
    try {
      const local = localSettingsState.value
      const paperSize: '58mm' | '80mm' =
        options.overridePaperSize ??
        (resolvedKot?.paper_size === '58mm' ? '58mm' : '80mm')
      const copies = resolvedKot?.config.behavior.copies ?? 1

      const html = renderKitchenTicketHtml(tx, resolvedKot, { paperSize })
      const escposBytes = buildKitchenTicketEscPos(
        tx,
        paperSize,
        resolvedKot?.config.behavior.auto_cut ?? true,
      )

      const mode = local.mode === 'manual_preview' ? 'browser_iframe' : local.mode
      try {
        await dispatchThermalJob({
          mode,
          escposBytes,
          html,
          copies,
          jobType: 'kot',
          bridgePrinterName: local.bridge_kot_printer || local.bridge_receipt_printer,
        })
        return true
      } catch {
        await printHtmlViaIframe(html, copies)
        return true
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencetak struk dapur (KOT).')
      return false
    } finally {
      printing.value = false
    }
  }

  async function testPrint(branchName = 'Jeevan POS'): Promise<boolean> {
    printing.value = true
    try {
      const local = localSettingsState.value
      const paper: PrintPaperSize =
        local.paper_override === 'inherit' ? '80mm' : local.paper_override
      const html = renderTestPrintHtml(paper, branchName)

      if (paper === '58mm' || paper === '80mm') {
        const escposBytes = buildTestPrintEscPos(paper, branchName)
        await dispatchThermalJob({
          mode: local.mode === 'manual_preview' ? 'browser_iframe' : local.mode,
          escposBytes,
          html,
          copies: 1,
          jobType: 'test',
          bridgePrinterName: local.bridge_receipt_printer,
        })
      } else {
        await printHtmlViaIframe(html, 1)
      }

      toast.success('Perintah tes cetak berhasil dikirim.')
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tes cetak gagal.')
      return false
    } finally {
      printing.value = false
    }
  }

  async function printShiftReport(
    shift: CashierShift,
    summary: CashierShiftSummary,
    resolved: ResolvedPrintTemplate | null = null,
    options: { actualCash?: number | null; notes?: string | null } = {},
  ): Promise<boolean> {
    printing.value = true
    try {
      const local = localSettingsState.value
      const paper = resolveEffectivePaperSize(resolved)
      const isThermal = paper === '58mm' || paper === '80mm'
      const html = renderShiftReportHtml(shift, summary, resolved, {
        ...options,
        paperSize: paper,
      })

      if (!isThermal) {
        await printHtmlViaIframe(html, 1)
        return true
      }

      const escposBytes = buildShiftReportEscPos(shift, summary, {
        paperWidth: paper === '58mm' ? '58mm' : '80mm',
        actualCash: options.actualCash,
        notes: options.notes,
        autoCut: resolved?.config.behavior.auto_cut ?? true,
      })

      try {
        await dispatchThermalJob({
          mode: local.mode === 'manual_preview' ? 'browser_iframe' : local.mode,
          escposBytes,
          html,
          copies: 1,
          jobType: 'receipt',
          bridgePrinterName: local.bridge_receipt_printer,
        })
      } catch {
        await printHtmlViaIframe(html, 1)
      }
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencetak Z-Report shift.')
      return false
    } finally {
      printing.value = false
    }
  }

  async function printPreviewHtml(html: string): Promise<void> {
    printing.value = true
    try {
      await printHtmlViaIframe(html, 1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mencetak pratinjau.')
    } finally {
      printing.value = false
    }
  }

  return {
    localSettings: localSettingsState,
    printing,
    updateLocalSettings,
    resolveEffectivePaperSize,
    shouldAutoPrintReceipt,
    shouldAutoPrintKot,
    printTransaction,
    printKitchenTicket,
    printShiftReport,
    printPreviewHtml,
    testPrint,
    connectSerialPrinter,
    connectUsbPrinter,
    pingLocalPrintBridge,
    isWebSerialSupported,
    isWebUsbSupported,
    hasActiveSerialConnection,
    hasActiveUsbConnection,
  }
}
