import {
  BookOpen,
  ClipboardList,
  CreditCard,
  FileText,
  PackageCheck,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Wallet,
} from '@lucide/vue'
import type { MenuNode } from '@/core/types/menu.types'

export const purchaseMenu: MenuNode = {
  key: 'purchase',
  label: 'Pembelian',
  icon: ShoppingBag,
  module: 'purchase',
  children: [
    {
      key: 'purchase.requests',
      label: 'Permintaan Pembelian',
      icon: FileText,
      routeName: 'purchase.requests.index',
      permission: 'purchase.request.view',
    },
    {
      key: 'purchase.orders',
      label: 'Pesanan Pembelian',
      icon: ClipboardList,
      routeName: 'purchase.orders.index',
      permission: 'purchase.order.view',
    },
    {
      key: 'purchase.goods-receipts',
      label: 'Penerimaan Barang',
      icon: PackageCheck,
      routeName: 'purchase.goods-receipts.index',
      permission: 'purchase.receipt.view',
    },
    {
      key: 'purchase.returns',
      label: 'Retur Pembelian',
      icon: RotateCcw,
      routeName: 'purchase.returns.index',
      permission: 'purchase.return.view',
    },
    {
      key: 'purchase.invoices',
      label: 'Faktur Pembelian',
      icon: ReceiptText,
      routeName: 'purchase.invoices.index',
      permission: 'purchase.invoice.view',
    },
    {
      key: 'purchase.payments',
      label: 'Pembayaran Supplier',
      icon: CreditCard,
      routeName: 'purchase.payments.index',
      permission: 'purchase.payment.view',
    },
    {
      key: 'purchase.supplier-catalog',
      label: 'Katalog Harga Supplier',
      icon: BookOpen,
      routeName: 'purchase.supplier-catalog.index',
      permission: 'purchase.order.view',
    },
    {
      key: 'purchase.supplier-credits',
      label: 'Saldo Kredit & DP',
      icon: Wallet,
      routeName: 'purchase.supplier-credits.index',
      permission: 'purchase.payment.view',
    },
  ],
}
