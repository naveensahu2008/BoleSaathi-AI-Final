import React, { useState } from 'react';
import { Warehouse, ArrowRightLeft, Plus } from 'lucide-react';
import { Language, StockMovement, WarehouseData, WarehouseItem } from '../types';

interface WarehouseDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: WarehouseData;
  onUpdateData: (next: WarehouseData) => void;
}

export const WarehouseDashboard: React.FC<WarehouseDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [movItemId, setMovItemId] = useState(data.items[0]?.id || '');
  const [movType, setMovType] = useState<StockMovement['type']>('Inward');
  const [movQty, setMovQty] = useState('');
  const [movDest, setMovDest] = useState('');
  const [movRef, setMovRef] = useState('');

  const [itemName, setItemName] = useState('');
  const [itemSku, setItemSku] = useState('');
  const [itemZone, setItemZone] = useState('Zone A');
  const [itemRack, setItemRack] = useState('Rack A-10');
  const [itemQty, setItemQty] = useState('');

  const totalUnits = data.items.reduce((s, i) => s + i.quantity, 0);
  const totalDamaged = data.items.reduce((s, i) => s + i.damagedQty, 0);

  const handleRecordMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(movQty);
    const targetItem = data.items.find((i) => i.id === movItemId) || data.items[0];
    if (!targetItem || !qty || qty <= 0) return;

    const movement: StockMovement = {
      id: `MOV-${Date.now()}`,
      itemId: targetItem.id,
      itemName: targetItem.name,
      type: movType,
      quantity: qty,
      fromLocation:
        movType === 'Inward' ? movDest.trim() || 'Supplier Dock' : `${targetItem.zone} · ${targetItem.rack}`,
      toLocation:
        movType === 'Inward' ? `${targetItem.zone} · ${targetItem.rack}` : movDest.trim() || 'Dispatch Bay',
      reference: movRef.trim() || `REF-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().split('T')[0],
    };

    const updatedItems = data.items.map((item) => {
      if (item.id !== targetItem.id) return item;
      if (movType === 'Inward' || movType === 'Returned') {
        return { ...item, quantity: item.quantity + qty };
      }
      if (movType === 'Outward') {
        return { ...item, quantity: Math.max(0, item.quantity - qty) };
      }
      if (movType === 'Damaged') {
        return {
          ...item,
          quantity: Math.max(0, item.quantity - qty),
          damagedQty: item.damagedQty + qty,
        };
      }
      if (movType === 'Transfer' && movDest.trim()) {
        return { ...item, rack: movDest.trim() };
      }
      return item;
    });

    onUpdateData({ items: updatedItems, movements: [movement, ...data.movements] });
    setMovQty('');
    setMovDest('');
    setMovRef('');
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const nextItem: WarehouseItem = {
      id: `WH-${Date.now()}`,
      sku: itemSku.trim() || `SKU-${Math.floor(100 + Math.random() * 899)}`,
      name: itemName.trim(),
      zone: itemZone,
      rack: itemRack,
      quantity: Number(itemQty) || 0,
      damagedQty: 0,
      unit: 'pcs',
    };
    onUpdateData({ ...data, items: [nextItem, ...data.items] });
    setItemName('');
    setItemSku('');
    setItemQty('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'गोदाम और स्टॉक प्रबंधन' : 'Warehouse Operations Hub'}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Stock inward/outward, rack location tracking, transfers &amp; dispatch logs
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Locations & Stock', hi: 'लोकेशन और स्टॉक' },
          { id: 'movements', en: `Inward / Outward (${data.movements.length})`, hi: `आवक-जावक (${data.movements.length})` },
          { id: 'damaged', en: 'Damaged & Returns', hi: 'क्षतिग्रस्त और रिटर्न' },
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
          <div className="text-xs text-slate-500">Tracked SKUs</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {data.items.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Good Stock</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">{totalUnits}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Movements Logged</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-num mt-1">
            {data.movements.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Damaged Units</div>
          <div className="text-2xl font-bold text-red-600 font-mono-num mt-1">{totalDamaged}</div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddItem}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item Name *"
              className="sm:col-span-4 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={itemSku}
              onChange={(e) => setItemSku(e.target.value)}
              placeholder="SKU"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="text"
              value={itemZone}
              onChange={(e) => setItemZone(e.target.value)}
              placeholder="Zone"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={itemRack}
              onChange={(e) => setItemRack(e.target.value)}
              placeholder="Rack"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder="Qty"
              className="sm:col-span-1 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-1 min-h-[42px] rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.items.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Warehouse className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                    <div className="text-xs text-slate-500 font-mono-num">
                      {item.sku} · {item.zone} · {item.rack}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-sm font-bold text-slate-900">
                    {item.quantity} {item.unit}
                  </div>
                  {item.damagedQty > 0 && (
                    <div className="text-xs text-red-600">{item.damagedQty} damaged</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'movements' && (
        <div className="space-y-4">
          <form
            onSubmit={handleRecordMovement}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <select
              value={movItemId}
              onChange={(e) => setMovItemId(e.target.value)}
              className="sm:col-span-3 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              {data.items.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </select>
            <select
              value={movType}
              onChange={(e) => setMovType(e.target.value as StockMovement['type'])}
              className="sm:col-span-2 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="Inward">Inward</option>
              <option value="Outward">Outward (Dispatch)</option>
              <option value="Transfer">Transfer Rack</option>
              <option value="Damaged">Mark Damaged</option>
              <option value="Returned">Returned Stock</option>
            </select>
            <input
              type="number"
              min={1}
              value={movQty}
              onChange={(e) => setMovQty(e.target.value)}
              placeholder="Qty *"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="text"
              value={movDest}
              onChange={(e) => setMovDest(e.target.value)}
              placeholder="Destination / New Rack"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Log Move</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.movements.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {m.type}: {m.itemName} ({m.quantity})
                  </div>
                  <div className="text-xs text-slate-500">
                    {m.fromLocation} → {m.toLocation} · {m.reference} · {m.date}
                  </div>
                </div>
                <span className="text-xs font-mono-num font-bold text-blue-700">{m.type}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'damaged' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.items.filter((i) => i.damagedQty > 0).map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                <div className="text-xs text-slate-500 font-mono-num">
                  {item.sku} · {item.zone} · {item.rack}
                </div>
              </div>
              <div className="text-sm font-bold text-red-600 font-mono-num">
                {item.damagedQty} {item.unit} damaged
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
