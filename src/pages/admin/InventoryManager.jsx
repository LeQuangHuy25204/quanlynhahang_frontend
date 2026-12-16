import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Package, Plus, ArrowDownToLine, ArrowUpFromLine, Check, X, History, Search, AlertTriangle, Truck } from 'lucide-react';
import { format } from 'date-fns';
import PaginationBar from '../../components/PaginationBar';

export default function InventoryManager() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('ingredients'); // ingredients | requests | transactions
  const [ingForm, setIngForm] = useState({ code: '', name: '', categoryId: '', unitId: '', minStock: 5, costPerUnit: 0, expiryDate: '' });
  const [txModal, setTxModal] = useState(null); // { ing, type: 'IMPORT' | 'EXPORT' | 'ADJUST' }
  const [txQty, setTxQty] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txReason, setTxReason] = useState('Hư hỏng / Hết hạn');
  const [txSupplierName, setTxSupplierName] = useState('');
  const [supplierForm, setSupplierForm] = useState({ name: '', phone: '', email: '', address: '', categoryNote: '' });
  const [ingSearch, setIngSearch] = useState('');
  const [ingCategory, setIngCategory] = useState('ALL');
  const [ingPage, setIngPage] = useState(1);
  const ING_PAGE_SIZE = 10;

  const { data: meta } = useQuery({
    queryKey: ['inventory-meta'],
    queryFn: () => apiClient.get('/inventory/meta').then((res) => res.data),
  });
  const { data: ingredients = [] } = useQuery({
    queryKey: ['ingredients'],
    queryFn: () => apiClient.get('/inventory/ingredients').then((res) => res.data || []),
  });
  const { data: requests = [] } = useQuery({
    queryKey: ['purchase-requests'],
    queryFn: () => apiClient.get('/inventory/purchase-requests').then((res) => res.data || []),
  });
  const { data: transactions = [] } = useQuery({
    queryKey: ['inventory-transactions'],
    queryFn: () => apiClient.get('/inventory/transactions').then((res) => res.data || []),
    enabled: tab === 'transactions',
  });
  const { data: suppliers = [] } = useQuery({
    queryKey: ['inventory-suppliers'],
    queryFn: () => apiClient.get('/inventory/suppliers').then((res) => res.data || []),
  });

  const createSupplierMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/inventory/suppliers', payload),
    onSuccess: () => {
      toast.success('Đã thêm nhà cung cấp mới!');
      setSupplierForm({ name: '', phone: '', email: '', address: '', categoryNote: '' });
      queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi thêm nhà cung cấp'),
  });

  const wastageMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/inventory/wastage', payload),
    onSuccess: () => {
      toast.success('Đã ghi nhận hao hụt / hủy nguyên liệu!');
      setTxModal(null);
      setTxQty('');
      setTxNote('');
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi ghi nhận hao hụt'),
  });

  const createIngMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/inventory/ingredients', payload),
    onSuccess: () => {
      toast.success('Đã thêm nguyên liệu mới!');
      setIngForm({ code: '', name: '', categoryId: '', unitId: '', minStock: 5, costPerUnit: 0, expiryDate: '' });
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi tạo nguyên liệu'),
  });

  const stockTxMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/inventory/stock-change', payload),
    onSuccess: () => {
      toast.success('Đã cập nhật tồn kho!');
      setTxModal(null);
      setTxQty('');
      setTxNote('');
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật kho'),
  });

  const reviewPrMutation = useMutation({
    mutationFn: ({ id, status, reviewNote }) => apiClient.patch(`/inventory/purchase-requests/${id}/review`, { status, reviewNote }),
    onSuccess: () => {
      toast.success('Đã xử lý phiếu yêu cầu');
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
    },
  });

  const importPrMutation = useMutation({
    mutationFn: (id) => apiClient.post(`/inventory/purchase-requests/${id}/complete`, { supplierName: 'Nhà cung cấp chính' }),
    onSuccess: () => {
      toast.success('Đã nhập kho hoàn tất và cộng vào tồn thực tế!');
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
    },
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Package className="text-primary" size={26} /> Quản lý Nguyên liệu & Kho
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Theo dõi tồn kho thực tế, lượng đang giữ chỗ cho đơn hàng, tồn khả dụng và duyệt yêu cầu nhập kho từ Bếp.
          </p>
        </div>

        <div className="flex bg-white p-1 rounded-xl border border-gray-200 flex-wrap">
          {[
            { id: 'ingredients', label: 'Tồn kho nguyên liệu' },
            { id: 'requests', label: `Yêu cầu nhập kho (${requests.filter((r) => r.Status === 'PENDING').length})` },
            { id: 'transactions', label: 'Lịch sử nhập/xuất' },
            { id: 'suppliers', label: `Nhà cung cấp (${suppliers.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold ${tab === t.id ? 'bg-primary text-white' : 'text-gray-600'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'ingredients' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createIngMutation.mutate({
                ...ingForm,
                categoryId: Number(ingForm.categoryId),
                unitId: Number(ingForm.unitId),
                minStock: Number(ingForm.minStock),
                costPerUnit: Number(ingForm.costPerUnit),
              });
            }}
            className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-2 md:grid-cols-4 gap-3"
          >
            <div className="col-span-2 md:col-span-4 font-extrabold text-sm text-gray-800 flex items-center gap-2">
              <Plus size={16} className="text-primary" /> Thêm nguyên liệu mới
            </div>
            <input
              placeholder="Mã NL (VD: NL_BO_MY)"
              value={ingForm.code}
              onChange={(e) => setIngForm({ ...ingForm, code: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
              required
            />
            <input
              placeholder="Tên nguyên liệu"
              value={ingForm.name}
              onChange={(e) => setIngForm({ ...ingForm, name: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
              required
            />
            <select
              value={ingForm.categoryId}
              onChange={(e) => setIngForm({ ...ingForm, categoryId: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs bg-white"
              required
            >
              <option value="">-- Phân loại --</option>
              {(meta?.categories || []).map((c) => (
                <option key={c.IngredientCategoryID} value={c.IngredientCategoryID}>{c.Name}</option>
              ))}
            </select>
            <select
              value={ingForm.unitId}
              onChange={(e) => setIngForm({ ...ingForm, unitId: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs bg-white"
              required
            >
              <option value="">-- Đơn vị tính --</option>
              {(meta?.units || []).map((u) => (
                <option key={u.UnitID} value={u.UnitID}>{u.Name} ({u.Code})</option>
              ))}
            </select>
            <input
              type="number"
              step="0.1"
              placeholder="Tồn tối thiểu"
              value={ingForm.minStock}
              onChange={(e) => setIngForm({ ...ingForm, minStock: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <input
              type="number"
              step="1000"
              placeholder="Giá vốn/ĐVT"
              value={ingForm.costPerUnit}
              onChange={(e) => setIngForm({ ...ingForm, costPerUnit: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <input
              type="date"
              value={ingForm.expiryDate}
              onChange={(e) => setIngForm({ ...ingForm, expiryDate: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <button type="submit" className="bg-primary text-white font-bold rounded-xl text-xs py-2">
              + Thêm nguyên liệu
            </button>
          </form>

          {(() => {
            const filteredIngredients = ingredients.filter((ing) => {
              const q = ingSearch.trim().toLowerCase();
              const matchesSearch =
                !q ||
                (ing.Name || '').toLowerCase().includes(q) ||
                (ing.Code || '').toLowerCase().includes(q);
              const matchesCat =
                ingCategory === 'ALL' || String(ing.CategoryID) === String(ingCategory);
              return matchesSearch && matchesCat;
            });
            const totalIngPages = Math.max(1, Math.ceil(filteredIngredients.length / ING_PAGE_SIZE));
            const safeIngPage = Math.min(ingPage, totalIngPages);
            const pagedIngredients = filteredIngredients.slice(
              (safeIngPage - 1) * ING_PAGE_SIZE,
              safeIngPage * ING_PAGE_SIZE
            );

            return (
              <>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 flex flex-col md:flex-row items-center justify-between gap-3">
                  <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input
                      type="text"
                      placeholder="Tìm theo tên hoặc mã nguyên liệu..."
                      value={ingSearch}
                      onChange={(e) => { setIngSearch(e.target.value); setIngPage(1); }}
                      className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:border-primary"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => { setIngCategory('ALL'); setIngPage(1); }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                        ingCategory === 'ALL' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Tất cả ({ingredients.length})
                    </button>
                    {(meta?.categories || []).map((c) => (
                      <button
                        key={c.IngredientCategoryID}
                        type="button"
                        onClick={() => { setIngCategory(c.IngredientCategoryID); setIngPage(1); }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                          String(ingCategory) === String(c.IngredientCategoryID)
                            ? 'bg-primary text-white'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {c.Name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead className="bg-gray-50 text-gray-500 uppercase">
                      <tr>
                        <th className="p-3">Mã / Tên</th>
                        <th className="p-3">Phân loại</th>
                        <th className="p-3 text-right">Thực tế</th>
                        <th className="p-3 text-right">Đang giữ (Order)</th>
                        <th className="p-3 text-right">Khả dụng</th>
                        <th className="p-3 text-right">Tối thiểu</th>
                        <th className="p-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {pagedIngredients.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="p-8 text-center text-gray-400 font-medium">
                            Không tìm thấy nguyên liệu phù hợp.
                          </td>
                        </tr>
                      ) : (
                        pagedIngredients.map((ing) => {
                          const avail = parseFloat(ing.AvailableStock ?? (ing.ActualStock - ing.ReservedStock));
                          const isLow = avail <= parseFloat(ing.MinStock || 0);
                          return (
                            <tr key={ing.IngredientID} className={isLow ? 'bg-red-50/40' : ''}>
                              <td className="p-3">
                                <p className="font-bold text-gray-900">{ing.Name}</p>
                                <p className="text-[10px] text-gray-400 font-mono">{ing.Code}</p>
                              </td>
                              <td className="p-3 text-gray-600">{ing.CategoryName}</td>
                              <td className="p-3 text-right font-semibold">{Number(ing.ActualStock)} {ing.UnitCode}</td>
                              <td className="p-3 text-right text-amber-600 font-semibold">{Number(ing.ReservedStock)} {ing.UnitCode}</td>
                              <td className={`p-3 text-right font-extrabold ${isLow ? 'text-red-600' : 'text-emerald-700'}`}>
                                {avail.toFixed(2)} {ing.UnitCode}
                              </td>
                              <td className="p-3 text-right text-gray-500">{Number(ing.MinStock)} {ing.UnitCode}</td>
                              <td className="p-3 text-right space-x-1.5">
                                <button
                                  onClick={() => setTxModal({ ing, type: 'IMPORT' })}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold hover:bg-emerald-100"
                                >
                                  <ArrowDownToLine size={12} className="inline mr-1" />Nhập
                                </button>
                                <button
                                  onClick={() => setTxModal({ ing, type: 'EXPORT' })}
                                  className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold hover:bg-amber-100"
                                >
                                  <ArrowUpFromLine size={12} className="inline mr-1" />Xuất
                                </button>
                                <button
                                  onClick={() => setTxModal({ ing, type: 'WASTAGE' })}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold hover:bg-rose-100"
                                >
                                  <AlertTriangle size={12} className="inline mr-1" />Hao hụt
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  <PaginationBar
                    currentPage={safeIngPage}
                    totalItems={filteredIngredients.length}
                    pageSize={ING_PAGE_SIZE}
                    onPageChange={setIngPage}
                    unitLabel="nguyên liệu"
                  />
                </div>
              </>
            );
          })()}
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          {requests.map((pr) => (
            <div key={pr.RequestID} className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col md:flex-row justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-gray-900">{pr.RequestCode}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 font-bold">{pr.Status}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">Người gửi: {pr.RequestedByName} · Lý do: {pr.Reason}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(pr.details || []).map((d) => (
                    <span key={d.DetailID} className="text-xs bg-gray-50 border px-2.5 py-1 rounded-lg font-semibold">
                      {d.IngredientName}: <strong>{d.RequestedQuantity} {d.UnitCode}</strong>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {pr.Status === 'PENDING' && (
                  <>
                    <button
                      onClick={() => reviewPrMutation.mutate({ id: pr.RequestID, status: 'APPROVED', reviewNote: 'Đã duyệt' })}
                      className="px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check size={14} /> Duyệt
                    </button>
                    <button
                      onClick={() => reviewPrMutation.mutate({ id: pr.RequestID, status: 'REJECTED', reviewNote: 'Từ chối' })}
                      className="px-3 py-2 rounded-xl bg-red-50 text-red-600 text-xs font-bold flex items-center gap-1"
                    >
                      <X size={14} /> Từ chối
                    </button>
                  </>
                )}
                {pr.Status === 'APPROVED' && (
                  <button
                    onClick={() => importPrMutation.mutate(pr.RequestID)}
                    className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Xác nhận nhập kho
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'transactions' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase">
              <tr>
                <th className="p-3">Thời gian</th>
                <th className="p-3">Nguyên liệu</th>
                <th className="p-3">Loại GD</th>
                <th className="p-3 text-right">Số lượng</th>
                <th className="p-3 text-right">Thực tế sau GD</th>
                <th className="p-3">Người thực hiện / Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transactions.map((t) => (
                <tr key={t.TransactionID}>
                  <td className="p-3 text-gray-500">{t.CreatedAt ? format(new Date(t.CreatedAt), 'dd/MM HH:mm') : '-'}</td>
                  <td className="p-3 font-bold text-gray-900">{t.IngredientName}</td>
                  <td className="p-3 font-mono font-bold text-primary">{t.TransactionType}</td>
                  <td className="p-3 text-right font-bold">{Number(t.Quantity)} {t.UnitCode}</td>
                  <td className="p-3 text-right">{Number(t.AfterActualStock)} {t.UnitCode}</td>
                  <td className="p-3 text-gray-600">{t.StaffName ? `${t.StaffName} — ` : ''}{t.Note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createSupplierMutation.mutate(supplierForm);
            }}
            className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div className="md:col-span-3 font-extrabold text-sm text-gray-800 flex items-center gap-2">
              <Truck size={16} className="text-primary" /> Thêm nhà cung cấp mới
            </div>
            <input
              placeholder="Tên nhà cung cấp *"
              value={supplierForm.name}
              onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
              required
            />
            <input
              placeholder="Số điện thoại"
              value={supplierForm.phone}
              onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <input
              placeholder="Email"
              value={supplierForm.email}
              onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <input
              placeholder="Địa chỉ"
              value={supplierForm.address}
              onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <input
              placeholder="Mặt hàng cung cấp (VD: Thịt bò Mỹ, Hải sản...)"
              value={supplierForm.categoryNote}
              onChange={(e) => setSupplierForm({ ...supplierForm, categoryNote: e.target.value })}
              className="px-3 py-2 border rounded-xl text-xs"
            />
            <button type="submit" disabled={createSupplierMutation.isPending} className="bg-primary text-white font-bold rounded-xl text-xs py-2">
              + Thêm nhà cung cấp
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 uppercase">
                <tr>
                  <th className="p-3">Nhà cung cấp</th>
                  <th className="p-3">Liên hệ</th>
                  <th className="p-3">Địa chỉ</th>
                  <th className="p-3">Mặt hàng cung cấp</th>
                  <th className="p-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {suppliers.map((sup) => (
                  <tr key={sup.SupplierID}>
                    <td className="p-3 font-bold text-gray-900">{sup.Name}</td>
                    <td className="p-3 text-gray-600">
                      <p>{sup.Phone || '—'}</p>
                      {sup.Email && <p className="text-[10px] text-gray-400">{sup.Email}</p>}
                    </td>
                    <td className="p-3 text-gray-600">{sup.Address || '—'}</td>
                    <td className="p-3 text-gray-700 font-medium">{sup.CategoryNote || '—'}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sup.IsActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                        {sup.IsActive ? 'Đang hợp tác' : 'Ngưng'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setTxModal(null)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-extrabold text-gray-900">
              {txModal.type === 'IMPORT' ? 'Nhập kho' : txModal.type === 'WASTAGE' ? 'Báo hao hụt / Hủy hàng' : 'Xuất kho'}: {txModal.ing.Name}
            </h3>
            {txModal.type === 'IMPORT' && suppliers.length > 0 && (
              <select
                value={txSupplierName}
                onChange={(e) => setTxSupplierName(e.target.value)}
                className="w-full p-3 border rounded-xl text-sm bg-white"
              >
                <option value="">-- Chọn nhà cung cấp (tùy chọn) --</option>
                {suppliers.map((sup) => (
                  <option key={sup.SupplierID} value={sup.Name}>{sup.Name}</option>
                ))}
              </select>
            )}
            {txModal.type === 'WASTAGE' && (
              <select
                value={txReason}
                onChange={(e) => setTxReason(e.target.value)}
                className="w-full p-3 border rounded-xl text-sm bg-white"
              >
                <option value="Hư hỏng / Hết hạn">Hư hỏng / Hết hạn sử dụng</option>
                <option value="Rơi vỡ / Đổ hỏng">Rơi vỡ / Đổ hỏng khi chế biến</option>
                <option value="Hao hụt kiểm kê">Hao hụt kiểm kê cuối ngày</option>
              </select>
            )}
            <input
              type="number"
              step="0.1"
              min="0.1"
              placeholder={`Số lượng (${txModal.ing.UnitCode})`}
              value={txQty}
              onChange={(e) => setTxQty(e.target.value)}
              className="w-full p-3 border rounded-xl text-sm"
            />
            <input
              type="text"
              placeholder="Ghi chú lý do..."
              value={txNote}
              onChange={(e) => setTxNote(e.target.value)}
              className="w-full p-3 border rounded-xl text-sm"
            />
            <button
              onClick={() => {
                if (txModal.type === 'WASTAGE') {
                  wastageMutation.mutate({
                    ingredientId: txModal.ing.IngredientID,
                    quantity: Number(txQty),
                    reason: txReason,
                    note: txNote,
                  });
                } else {
                  stockTxMutation.mutate({
                    ingredientId: txModal.ing.IngredientID,
                    transactionType: txModal.type,
                    quantity: Number(txQty),
                    supplierName: txSupplierName || 'Nhập trực tiếp',
                    note: txNote,
                  });
                }
              }}
              className={`w-full py-3 text-white font-bold rounded-xl text-sm ${txModal.type === 'WASTAGE' ? 'bg-rose-600' : 'bg-primary'}`}
            >
              Xác nhận
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
