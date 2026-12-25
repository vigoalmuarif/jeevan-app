import api from '@/core/api/axios'

export type PurchasePdfDocumentType = 'request' | 'order' | 'receipt' | 'invoice' | 'return' | 'payment'

function resolvePdfEndpoint(type: PurchasePdfDocumentType, id: number): string {
  switch (type) {
    case 'request':
      return `/purchase-requests/${id}/pdf`
    case 'order':
      return `/purchase/orders/${id}/pdf`
    case 'receipt':
      return `/goods-receipts/${id}/pdf`
    case 'invoice':
      return `/purchase/invoices/${id}/pdf`
    case 'return':
      return `/purchase/returns/${id}/pdf`
    case 'payment':
      return `/purchase/payments/${id}/pdf`
  }
}

async function fetchPdfBlob(type: PurchasePdfDocumentType, id: number, download = false): Promise<Blob> {
  const endpoint = resolvePdfEndpoint(type, id)
  const response = await api.get(endpoint, {
    params: download ? { download: 1 } : undefined,
    responseType: 'blob',
  })

  return new Blob([response.data], { type: 'application/pdf' })
}

export async function downloadPurchasePdf(
  type: PurchasePdfDocumentType,
  id: number,
  documentNumber?: string,
): Promise<void> {
  const blob = await fetchPdfBlob(type, id, true)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const safeName = (documentNumber || `${type}-${id}`).replace(/[^A-Za-z0-9\-_]/g, '-')

  link.href = url
  link.download = `${safeName}.pdf`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function printPurchasePdf(
  type: PurchasePdfDocumentType,
  id: number,
): Promise<void> {
  const blob = await fetchPdfBlob(type, id, false)
  const url = URL.createObjectURL(blob)

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.src = url

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe)
      }
      URL.revokeObjectURL(url)
    }, 60_000)
  }

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } catch {
      window.open(url, '_blank', 'noopener')
    } finally {
      cleanup()
    }
  }

  document.body.appendChild(iframe)
}
