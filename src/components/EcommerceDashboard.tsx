import React, { useState } from 'react';
import { Package, Truck, RotateCcw, Plus, AlertTriangle } from 'lucide-react';
import { EcommerceData, EcomOrder, EcomProduct, Language, OrderStatus } from '../types';
import { formatINR } from '../utils/storage';
import { DonutBreakdownChart } from './Charts';

interface EcommerceDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: EcommerceData;
  onUpdateData: (next: EcommerceData) => void;
}

const STATUS_FLOW: OrderStatus[] = ['Pending', 'Packed', 'Shipped', 'Delivered', 'Returned', 'Damaged'];

export const EcommerceDashboard: React.FC<EcommerceDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodMarket, setProdMarket] = useState<EcomProduct['marketplace']>('Amazon');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCost, setProdCost] = useState('');
  const [prodStock, setProdStock] = useState('');

  const [ordCustomer, setOrdCustomer] = useState('');
  const [ordCity, setOrdCity] = useState('');
  const [ordProduct, setOrdProduct] = useState(data.products[0]?.name || '');
  const [ordQty, setOrdQty] = useState('1');

  const lowStock = data.products.filter((p) => p.stock <= p.lowStockAlert);
  const deliveredRevenue = data.orders
    .filter((o) => o.status === 'Delivered' || o.status === 'Shipped')
    .reduce((s, o) => s + o.totalAmount, 0);
  const returnsCount = data.orders.filter((o) => o.status === 'Returned' || o.status === 'Damaged').length;
  const estProfit = data.orders
    .filter((o) => o.status !== 'Returned' && o.status !== 'Damaged')
    .reduce((sum, o) => {
      const prod = data.products.find((p) => p.name === o.productName);
      const margin = prod ? (prod.price - prod.cost) * o.qty : Math.round(o.totalAmount * 0.35);
      return sum + margin;
    }, 0);

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodPrice) return;
    const newP: EcomProduct = {
      id: `EC-${Date.now()}`,
      sku: prodSku.trim() || `SKU-${Math.floor(100 + Math.random() * 899)}`,
      name: prodName.trim(),
      marketplace: prodMarket,
      price: Number(prodPrice) || 499,
      cost: Number(prodCost) || 250,
      stock: Number(prodStock) || 10,
      lowStockAlert: 6,
    };
    onUpdateData({ ...data, products: [newP, ...data.products] });
    setProdName('');
    setProdSku('');
    setProdPrice('');
    setProdCost('');
    setProdStock('');
  };

  const handleAddOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ordCustomer.trim()) return;
    const prod = data.products.find((p) => p.name === ordProduct) || data.products[0];
    const qty = Math.max(1, Number(ordQty) || 1);
    const nextOrder: EcomOrder = {
      id: `ORD-${Date.now()}`,
      orderNumber: `BS-${Math.floor(10000 + Math.random() * 89999)}`,
      customerName: ordCustomer.trim(),
      city: ordCity.trim() || 'Delhi',
      productName: prod ? prod.name : ordProduct,
      qty,
      totalAmount: (prod ? prod.price : 500) * qty,
      status: 'Pending',
      date: new Date().toISOString().split('T')[0],
    };
    onUpdateData({ ...data, orders: [nextOrder, ...data.orders] });
    setOrdCustomer('');
    setOrdCity('');
  };

  const updateOrderStatus = (id: string, status: OrderStatus) => {
    onUpdateData({
      ...data,
      orders: data.orders.map((o) =>
        o.id === id
          ? {
              ...o,
              status,
              courier: status === 'Shipped' && !o.courier ? 'Delhivery' : o.courier,
              trackingId:
                status === 'Shipped' && !o.trackingId
                  ? `DLV${Math.floor(1000000 + Math.random() * 8999999)}`
                  : o.trackingId,
            }
          : o
      ),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'ई-कॉमर्स विक्रेता केंद्र' : 'E-commerce Seller Hub'}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          SKU inventory, order dispatch tracking, returns &amp; profit reports
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Sales & Reports', hi: 'बिक्री रिपोर्ट' },
          { id: 'orders', en: `Orders (${data.orders.length})`, hi: `ऑर्डर (${data.orders.length})` },
          { id: 'inventory', en: `Inventory (${lowStock.length} Low)`, hi: `स्टॉक (${lowStock.length} कम)` },
          { id: 'returns', en: `Returns & Damaged (${returnsCount})`, hi: `रिटर्न (${returnsCount})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${
              activeTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {language === 'hi' ? t.hi : t.en}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active &amp; Delivered Sales</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {formatINR(deliveredRevenue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Estimated Margin Profit</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(estProfit)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Low-Stock SKUs</div>
          <div className="text-2xl font-bold text-amber-700 font-mono-num mt-1">
            {lowStock.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Returns / Damaged</div>
          <div className="text-2xl font-bold text-red-600 font-mono-num mt-1">{returnsCount}</div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-bold text-base text-slate-900 mb-4">
              Marketplace Sales &amp; Profit Split
            </h2>
            <DonutBreakdownChart
              centerLabel="Est. Profit"
              centerValue={formatINR(estProfit)}
              segments={[
                { label: 'Shipped & Delivered', value: deliveredRevenue, color: '#2563eb' },
                { label: 'Net Margin', value: estProfit, color: '#10b981' },
                {
                  label: 'Returned Value',
                  value: data.orders
                    .filter((o) => o.status === 'Returned' || o.status === 'Damaged')
                    .reduce((s, o) => s + o.totalAmount, 0),
                  color: '#ef4444',
                },
              ]}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-slate-900">
              Low-Stock Alerts
            </h2>
            {lowStock.length === 0 ? (
              <p className="text-sm text-slate-500">All SKUs have healthy inventory.</p>
            ) : (
              lowStock.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-600">
                        {p.sku} · {p.marketplace}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-bold font-mono-num text-amber-800">
                    {p.stock} left
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddOrder}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={ordCustomer}
              onChange={(e) => setOrdCustomer(e.target.value)}
              placeholder="Customer Name *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={ordCity}
              onChange={(e) => setOrdCity(e.target.value)}
              placeholder="City"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <select
              value={ordProduct}
              onChange={(e) => setOrdProduct(e.target.value)}
              className="sm:col-span-4 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              {data.products.map((p) => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={ordQty}
              onChange={(e) => setOrdQty(e.target.value)}
              className="sm:col-span-1 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add Order</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.orders.map((ord) => (
              <div key={ord.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Truck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {ord.orderNumber} · {ord.customerName} ({ord.city})
                    </div>
                    <div className="text-xs text-slate-500">
                      {ord.productName} x {ord.qty} ·{' '}
                      <span className="font-mono-num font-semibold text-slate-700">
                        {formatINR(ord.totalAmount)}
                      </span>
                      {ord.trackingId ? ` · ${ord.courier} (${ord.trackingId})` : ''}
                    </div>
                  </div>
                </div>
                <select
                  value={ord.status}
                  onChange={(e) => updateOrderStatus(ord.id, e.target.value as OrderStatus)}
                  className="min-h-[38px] px-3 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {STATUS_FLOW.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddProduct}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Product Name *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={prodSku}
              onChange={(e) => setProdSku(e.target.value)}
              placeholder="SKU"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <select
              value={prodMarket}
              onChange={(e) => setProdMarket(e.target.value as EcomProduct['marketplace'])}
              className="sm:col-span-2 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="Amazon">Amazon</option>
              <option value="Flipkart">Flipkart</option>
              <option value="Meesho">Meesho</option>
              <option value="Direct">Direct</option>
            </select>
            <input
              type="number"
              value={prodPrice}
              onChange={(e) => setProdPrice(e.target.value)}
              placeholder="Price ₹"
              className="sm:col-span-2 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="number"
              value={prodStock}
              onChange={(e) => setProdStock(e.target.value)}
              placeholder="Stock"
              className="sm:col-span-1 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Package className="w-4 h-4" />
              <span>Add SKU</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.products.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                  <div className="text-xs text-slate-500 font-mono-num">
                    {p.sku} · {p.marketplace} · Sell {formatINR(p.price)} / Cost {formatINR(p.cost)}
                  </div>
                </div>
                <div className="flex items-center gap-2 font-mono-num">
                  <span
                    className={`text-sm font-bold ${
                      p.stock <= p.lowStockAlert ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {p.stock} units
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateData({
                        ...data,
                        products: data.products.map((item) =>
                          item.id === p.id ? { ...item, stock: item.stock + 5 } : item
                        ),
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold rounded bg-slate-100 hover:bg-slate-200"
                  >
                    +5 Restock
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'returns' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.orders.filter((o) => o.status === 'Returned' || o.status === 'Damaged').length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No returned or damaged orders recorded.
            </div>
          ) : (
            data.orders
              .filter((o) => o.status === 'Returned' || o.status === 'Damaged')
              .map((o) => (
                <div key={o.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <RotateCcw className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {o.orderNumber} · {o.productName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {o.customerName} ({o.city}) · Reason: {o.returnReason || 'Customer Return'}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-red-600 font-mono-num">
                    {formatINR(o.totalAmount)}
                  </div>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  );
};
