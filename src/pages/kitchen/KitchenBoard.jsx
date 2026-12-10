import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { ChefHat, Flame, CheckCircle2, Clock, Package, PlusCircle, AlertTriangle, Power } from 'lucide-react';
import { format } from 'date-fns';

export default function KitchenBoard() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('orders'); // orders | stock | menu
  const [prReason, setPrReason] = useState('');
  const [prItems, setPrItems] = useState([{ ingredientId: '', requestedQuantity: '', note: '' }]);

  const { data: ordersData = [], isLoading: loadingOrders } = useQuery({
    queryKey: ['kitchen-orders'],
    queryFn: () => apiClient.get('/orders').then((res) => res.data || []),
    refetchInterval: 5000,
  });

  const { data: ingredients = [] } = useQuery({
    queryKey: ['ingredients'],
    queryFn: () => apiClient.get('/inventory/ingredients').then((res) => res.data || []),
  });

  const { data: purchaseRequests = [] } = useQuery({
    queryKey: ['purchase-requests'],
    queryFn: () => apiClient.get('/inventory/purchase-requests').then((res) => res.data || []),
  });

  const { data: menuData } = useQuery({
    queryKey: ['menu-kitchen'],
    queryFn: () => apiClient.get('/menu?includeInactive=true').then((res) => res.data),
  });

  const statusMutation = useMutation({
    mutationFn: ({ orderLineId, status }) =>
      apiClient.put(`/orders/lines/${orderLineId}/status`, { status }),
    onSuccess: (res) => {
      toast.success(res.message || 'Đã cập nhật trạng thái món');
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể cập nhật trạng thái'),
  });

  const toggleMenuMutation = useMutation({
    mutationFn: ({ menuItemId, isAvailable, reason }) =>
      apiClient.patch(`/menu/items/${menuItemId}/availability`, { isAvailable, reason }),
    onSuccess: () => {
      toast.success('Đã cập nhật trạng thái phục vụ món');
      queryClient.invalidateQueries({ queryKey: ['menu-kitchen'] });
      queryClient.invalidateQueries({ queryKey: ['menu'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật món'),
  });

  const createPrMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/inventory/purchase-requests', payload),
    onSuccess: () => {
      toast.success('Đã gửi phiếu yêu cầu nhập kho tới Quản lý nhà hàng!');
      setPrReason('');
      setPrItems([{ ingredientId: '', requestedQuantity: '', note: '' }]);
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể gửi yêu cầu nhập kho'),
  });

  // Flatten active order lines
  const allLines = [];
  for (const ord of ordersData) {
    for (const line of ord.lines || []) {
      allLines.push({
        ...line,
        TableName: ord.TableName,
        AreaName: ord.AreaName,
        RoomName: ord.RoomName,
        OrderNumber: ord.OrderNumber,
      });
    }
  }

  const waitingLines = allLines.filter((l) => [0, 2].includes(l.Status));
  const cookingLines = allLines.filter((l) => l.Status === 4);
  const readyLines = allLines.filter((l) => l.Status === 5);

  const menuItems = (menuData?.categories || []).flatMap((c) =>
    (c.items || []).map((i) => ({ ...i, categoryName: c.name }))
  );

  const handleSubmitPR = (e) => {
    e.preventDefault();
    const validItems = prItems
      .filter((x) => x.ingredientId && Number(x.requestedQuantity) > 0)
      .map((x) => ({
        ingredientId: Number(x.ingredientId),
        requestedQuantity: Number(x.requestedQuantity),
        note: x.note,
      }));
    if (!prReason.trim() || validItems.length === 0) {
      toast.error('Vui lòng nhập lý do và chọn ít nhất 1 nguyên liệu.');
      return;
    }
    createPrMutation.mutate({ reason: prReason.trim(), items: validItems });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2.5">
            <ChefHat className="text-primary" size={28} />
            Khu Vực Bếp — Chế Biến & Nguyên Liệu
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Nhận đơn realtime, xem đầy đủ tùy chọn món và gửi yêu cầu bổ sung nguyên liệu.
          </p>
        </div>

        <div className="flex bg-white p-1 rounded-xl border border-gray-200 shadow-xs">
          {[
            { id: 'orders', label: `Đơn chế biến (${waitingLines.length + cookingLines.length})` },
            { id: 'stock', label: 'Kho & Yêu cầu nhập' },
            { id: 'menu', label: 'Báo hết món' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === t.id ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'orders' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cột 1: Chờ tiếp nhận / Đã tiếp nhận */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <span className="font-extrabold text-gray-800 flex items-center gap-2">
                <Clock size={18} className="text-amber-500" /> Chờ chế biến
              </span>
              <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 rounded-full text-xs font-bold">
                {waitingLines.length}
              </span>
            </div>
            <div className="space-y-3 flex-1">
              {loadingOrders ? (
                <p className="text-xs text-gray-400 text-center py-8">Đang tải đơn...</p>
              ) : waitingLines.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">Không có món chờ chế biến</p>
              ) : (
                waitingLines.map((line) => (
                  <KitchenLineCard
                    key={line.OrderLineID}
                    line={line}
                    actions={
                      <div className="flex gap-2 mt-3">
                        {line.Status === 0 && (
                          <button
                            onClick={() => statusMutation.mutate({ orderLineId: line.OrderLineID, status: 2 })}
                            className="flex-1 py-2 rounded-xl bg-blue-50 text-blue-700 font-bold text-xs hover:bg-blue-100"
                          >
                            Tiếp nhận
                          </button>
                        )}
                        <button
                          onClick={() => statusMutation.mutate({ orderLineId: line.OrderLineID, status: 4 })}
                          className="flex-1 py-2 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover"
                        >
                          Bắt đầu nấu
                        </button>
                      </div>
                    }
                  />
                ))
              )}
            </div>
          </div>

          {/* Cột 2: Đang chế biến */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <span className="font-extrabold text-gray-800 flex items-center gap-2">
                <Flame size={18} className="text-orange-500" /> Đang chế biến
              </span>
              <span className="px-2.5 py-0.5 bg-orange-50 text-orange-700 rounded-full text-xs font-bold">
                {cookingLines.length}
              </span>
            </div>
            <div className="space-y-3 flex-1">
              {cookingLines.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">Chưa có món đang nấu</p>
              ) : (
                cookingLines.map((line) => (
                  <KitchenLineCard
                    key={line.OrderLineID}
                    line={line}
                    actions={
                      <button
                        onClick={() => statusMutation.mutate({ orderLineId: line.OrderLineID, status: 5 })}
                        className="w-full mt-3 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700"
                      >
                        Hoàn thành — Báo Phục vụ
                      </button>
                    }
                  />
                ))
              )}
            </div>
          </div>

          {/* Cột 3: Đã hoàn thành / Chờ phục vụ */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <span className="font-extrabold text-gray-800 flex items-center gap-2">
                <CheckCircle2 size={18} className="text-emerald-600" /> Hoàn thành (Chờ ra món)
              </span>
              <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold">
                {readyLines.length}
              </span>
            </div>
            <div className="space-y-3 flex-1">
              {readyLines.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">Chưa có món chờ phục vụ</p>
              ) : (
                readyLines.map((line) => (
                  <KitchenLineCard
                    key={line.OrderLineID}
                    line={line}
                    actions={
                      <div className="mt-2 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg text-center">
                        Đã báo nhân viên phục vụ mang ra bàn
                      </div>
                    }
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'stock' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Tồn kho nguyên liệu */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5">
            <h2 className="font-extrabold text-gray-900 mb-4 flex items-center gap-2">
              <Package size={18} className="text-primary" /> Tồn kho nguyên liệu khả dụng
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-400 uppercase">
                    <th className="py-2">Nguyên liệu</th>
                    <th className="py-2 text-right">Thực tế</th>
                    <th className="py-2 text-right">Đang giữ</th>
                    <th className="py-2 text-right">Khả dụng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {ingredients.map((ing) => {
                    const avail = parseFloat(ing.AvailableStock ?? (ing.ActualStock - ing.ReservedStock));
                    const isLow = avail <= parseFloat(ing.MinStock || 0);
                    return (
                      <tr key={ing.IngredientID} className={isLow ? 'bg-red-50/50' : ''}>
                        <td className="py-2.5 font-bold text-gray-800">
                          {ing.Name}
                          {isLow && (
                            <span className="ml-2 inline-flex items-center gap-1 text-[10px] text-red-600 font-bold">
                              <AlertTriangle size={11} /> Sắp hết
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">{Number(ing.ActualStock)} {ing.UnitCode}</td>
                        <td className="py-2.5 text-right text-amber-600">{Number(ing.ReservedStock)} {ing.UnitCode}</td>
                        <td className={`py-2.5 text-right font-extrabold ${isLow ? 'text-red-600' : 'text-emerald-700'}`}>
                          {avail.toFixed(2)} {ing.UnitCode}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Gửi phiếu yêu cầu nhập kho */}
          <div className="space-y-6">
            <form onSubmit={handleSubmitPR} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
              <h2 className="font-extrabold text-gray-900 flex items-center gap-2">
                <PlusCircle size={18} className="text-primary" /> Gửi yêu cầu bổ sung nguyên liệu
              </h2>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Lý do / Ghi chú cho Quản lý</label>
                <input
                  type="text"
                  value={prReason}
                  onChange={(e) => setPrReason(e.target.value)}
                  placeholder="Ví dụ: Thịt bò Mỹ sắp hết cho ca tối..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  required
                />
              </div>

              <div className="space-y-2">
                {prItems.map((row, idx) => (
                  <div key={idx} className="flex gap-2">
                    <select
                      value={row.ingredientId}
                      onChange={(e) => {
                        const next = [...prItems];
                        next[idx].ingredientId = e.target.value;
                        setPrItems(next);
                      }}
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                      required
                    >
                      <option value="">-- Chọn nguyên liệu --</option>
                      {ingredients.map((ing) => (
                        <option key={ing.IngredientID} value={ing.IngredientID}>
                          {ing.Name} (Còn {Number(ing.AvailableStock ?? ing.ActualStock)} {ing.UnitCode})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      placeholder="SL cần"
                      value={row.requestedQuantity}
                      onChange={(e) => {
                        const next = [...prItems];
                        next[idx].requestedQuantity = e.target.value;
                        setPrItems(next);
                      }}
                      className="w-24 px-3 py-2 border border-gray-200 rounded-xl text-xs"
                      required
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setPrItems([...prItems, { ingredientId: '', requestedQuantity: '', note: '' }])}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  + Thêm dòng nguyên liệu
                </button>
              </div>

              <button
                type="submit"
                disabled={createPrMutation.isPending}
                className="w-full py-2.5 bg-primary text-white font-bold rounded-xl text-sm hover:bg-primary-hover"
              >
                {createPrMutation.isPending ? 'Đang gửi...' : 'Gửi phiếu yêu cầu nhập kho'}
              </button>
            </form>

            {/* Lịch sử yêu cầu đã gửi */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h3 className="font-bold text-sm text-gray-800 mb-3">Yêu cầu đã gửi gần đây</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {purchaseRequests.map((pr) => (
                  <div key={pr.RequestID} className="p-3 rounded-xl border border-gray-100 bg-gray-50 text-xs flex justify-between items-center">
                    <div>
                      <span className="font-bold text-gray-900">{pr.RequestCode}</span> — {pr.Reason}
                      <p className="text-gray-500 mt-0.5">
                        {(pr.details || []).map((d) => `${d.IngredientName}: ${d.RequestedQuantity} ${d.UnitCode}`).join(', ')}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      pr.Status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' :
                      pr.Status === 'APPROVED' ? 'bg-blue-100 text-blue-700' :
                      pr.Status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                      'bg-amber-100 text-amber-700'
                    }`}>
                      {pr.Status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'menu' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 className="font-extrabold text-gray-900 mb-4 flex items-center gap-2">
            <Power size={18} className="text-primary" /> Bật / Tạm ngừng bán món khi hết nguyên liệu
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {menuItems.map((item) => (
              <div key={item.menuItemId} className="p-3.5 rounded-xl border border-gray-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-gray-900 truncate">{item.name}</p>
                  <p className="text-xs text-gray-500">{item.categoryName}</p>
                  {item.isOutOfStock && (
                    <span className="text-[10px] text-red-600 font-bold">Hết hàng / Thiếu nguyên liệu</span>
                  )}
                </div>
                <button
                  onClick={() => {
                    const nextAvail = !item.isAvailable;
                    const reason = nextAvail ? null : (prompt(`Lý do tạm ngừng món "${item.name}":`, 'Hết nguyên liệu') || 'Hết nguyên liệu');
                    toggleMenuMutation.mutate({ menuItemId: item.menuItemId, isAvailable: nextAvail, reason });
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 ${
                    item.isAvailable
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {item.isAvailable ? 'Đang bán' : 'Tạm ngừng'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function KitchenLineCard({ line, actions }) {
  return (
    <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/60">
      <div className="flex justify-between items-start gap-2">
        <div>
          <span className="text-[11px] font-extrabold text-primary uppercase">
            {line.TableName} ({line.AreaName}{line.RoomName ? ` - ${line.RoomName}` : ''})
          </span>
          <h4 className="font-extrabold text-sm text-gray-900 mt-0.5">
            {line.MenuItemName} <span className="text-primary">× {Number(line.Quantity)}</span>
          </h4>
        </div>
        <span className="text-[10px] text-gray-400 font-mono">
          {line.CreatedAt ? format(new Date(line.CreatedAt), 'HH:mm') : ''}
        </span>
      </div>

      {Array.isArray(line.options) && line.options.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {line.options.map((o, idx) => (
            <span key={idx} className="text-[11px] bg-white border border-gray-200 px-2 py-0.5 rounded-md font-semibold text-gray-700">
              {o.optionGroupName}: <strong className="text-primary">{o.optionValueName}</strong>
            </span>
          ))}
        </div>
      )}

      {line.Note && (
        <p className="mt-2 text-xs text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
          Ghi chú: {line.Note}
        </p>
      )}

      {actions}
    </div>
  );
}
