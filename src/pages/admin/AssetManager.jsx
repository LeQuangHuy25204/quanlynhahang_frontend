import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Wrench, Plus, ShieldAlert } from 'lucide-react';
import { format } from 'date-fns';

export default function AssetManager() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('assets'); // assets | maintenance | transactions
  const [assetForm, setAssetForm] = useState({ assetCode: '', name: '', categoryId: '', unit: 'Cái', totalQuantity: 10, unitValue: 0, note: '' });
  const [txModal, setTxModal] = useState(null);
  const [txData, setTxData] = useState({ txType: 'IMPORT', quantity: 1, note: '' });

  const { data: categories = [] } = useQuery({
    queryKey: ['asset-categories'],
    queryFn: () => apiClient.get('/assets/categories').then((res) => res.data || []),
  });
  const { data: assets = [] } = useQuery({
    queryKey: ['assets'],
    queryFn: () => apiClient.get('/assets').then((res) => res.data || []),
  });
  const { data: maintenance = [] } = useQuery({
    queryKey: ['asset-maintenance'],
    queryFn: () => apiClient.get('/assets/maintenance').then((res) => res.data || []),
    enabled: tab === 'maintenance',
  });
  const { data: transactions = [] } = useQuery({
    queryKey: ['asset-transactions'],
    queryFn: () => apiClient.get('/assets/transactions').then((res) => res.data || []),
    enabled: tab === 'transactions',
  });

  const createAssetMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/assets', payload),
    onSuccess: () => {
      toast.success('Đã thêm dụng cụ / thiết bị!');
      setAssetForm({ assetCode: '', name: '', categoryId: '', unit: 'Cái', totalQuantity: 10, unitValue: 0, note: '' });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi thêm tài sản'),
  });

  const txMutation = useMutation({
    mutationFn: ({ assetId, ...payload }) => apiClient.post(`/assets/${assetId}/transaction`, payload),
    onSuccess: () => {
      toast.success('Đã ghi nhận biến động dụng cụ!');
      setTxModal(null);
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['asset-transactions'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật dụng cụ'),
  });

  const maintMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/assets/maintenance', payload),
    onSuccess: () => {
      toast.success('Đã tạo phiếu bảo trì thiết bị!');
      queryClient.invalidateQueries({ queryKey: ['asset-maintenance'] });
    },
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Wrench className="text-primary" size={26} /> Quản lý Dụng cụ & Tài sản Nhà hàng
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Quản lý tách biệt bát đĩa, nồi lẩu, bếp từ, máy POS theo số lượng, hư hỏng và lịch bảo trì.
          </p>
        </div>

        <div className="flex bg-white p-1 rounded-xl border border-gray-200">
          {[
            { id: 'assets', label: 'Danh mục dụng cụ' },
            { id: 'maintenance', label: 'Bảo trì thiết bị' },
            { id: 'transactions', label: 'Lịch sử biến động' },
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

      {tab === 'assets' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createAssetMutation.mutate({
                ...assetForm,
                categoryId: Number(assetForm.categoryId),
                totalQuantity: Number(assetForm.totalQuantity),
                unitValue: Number(assetForm.unitValue),
              });
            }}
            className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-2 md:grid-cols-4 gap-3"
          >
            <div className="col-span-2 md:col-span-4 font-extrabold text-sm text-gray-800 flex items-center gap-2">
              <Plus size={16} className="text-primary" /> Thêm dụng cụ / thiết bị mới
            </div>
            <input placeholder="Mã TS (VD: DC_NOI_LAU)" value={assetForm.assetCode} onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" required />
            <input placeholder="Tên dụng cụ / thiết bị" value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" required />
            <select value={assetForm.categoryId} onChange={(e) => setAssetForm({ ...assetForm, categoryId: e.target.value })} className="px-3 py-2 border rounded-xl text-xs bg-white" required>
              <option value="">-- Nhóm dụng cụ --</option>
              {categories.map((c) => <option key={c.AssetCategoryID} value={c.AssetCategoryID}>{c.Name}</option>)}
            </select>
            <input placeholder="Ghi chú / Vị trí (VD: Khu VIP, Bếp)" value={assetForm.note} onChange={(e) => setAssetForm({ ...assetForm, note: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" />
            <input type="number" min="0" placeholder="Số lượng" value={assetForm.totalQuantity} onChange={(e) => setAssetForm({ ...assetForm, totalQuantity: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" />
            <input placeholder="ĐVT (Cái, Bộ)" value={assetForm.unit} onChange={(e) => setAssetForm({ ...assetForm, unit: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" />
            <input type="number" min="0" step="1000" placeholder="Giá trị (đ)" value={assetForm.unitValue} onChange={(e) => setAssetForm({ ...assetForm, unitValue: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" />
            <button type="submit" className="bg-primary text-white font-bold rounded-xl text-xs py-2">+ Thêm tài sản</button>
          </form>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 uppercase">
                <tr>
                  <th className="p-3">Mã / Tên</th>
                  <th className="p-3">Nhóm</th>
                  <th className="p-3">Khu vực / Vị trí</th>
                  <th className="p-3 text-right">Tổng / Khả dụng</th>
                  <th className="p-3 text-right">Hư hỏng</th>
                  <th className="p-3 text-center">Tình trạng</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {assets.map((a) => (
                  <tr key={a.AssetID}>
                    <td className="p-3">
                      <p className="font-bold text-gray-900">{a.Name}</p>
                      <p className="text-[10px] text-gray-400 font-mono">{a.AssetCode}</p>
                    </td>
                    <td className="p-3">{a.CategoryName}</td>
                    <td className="p-3 text-gray-500">{a.AreaName || a.Note || 'Kho chung'}</td>
                    <td className="p-3 text-right font-bold">{a.TotalQuantity} / {a.AvailableQuantity} {a.Unit}</td>
                    <td className="p-3 text-right text-red-600 font-semibold">{a.BrokenQuantity || 0} {a.Unit}</td>
                    <td className="p-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">{a.Status || 'GOOD'}</span>
                    </td>
                    <td className="p-3 text-right space-x-1.5">
                      <button
                        onClick={() => { setTxData({ txType: 'DAMAGE', quantity: 1, note: '' }); setTxModal(a); }}
                        className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-bold"
                      >
                        Báo hỏng / Nhập
                      </button>
                      <button
                        onClick={() => {
                          const desc = prompt(`Nội dung bảo trì cho "${a.Name}":`, 'Bảo trì định kỳ');
                          if (desc) maintMutation.mutate({ assetId: a.AssetID, issueDescription: desc, cost: 0 });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold"
                      >
                        Bảo trì
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'maintenance' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase">
              <tr>
                <th className="p-3">Thiết bị</th>
                <th className="p-3">Nội dung bảo trì</th>
                <th className="p-3">Ngày tạo</th>
                <th className="p-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {maintenance.map((m) => (
                <tr key={m.MaintenanceID}>
                  <td className="p-3 font-bold text-gray-900">{m.AssetName}</td>
                  <td className="p-3">{m.IssueDescription}</td>
                  <td className="p-3 text-gray-500">{m.ReportedAt ? format(new Date(m.ReportedAt), 'dd/MM/yyyy HH:mm') : '-'}</td>
                  <td className="p-3 font-bold text-primary">{m.Status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase">
              <tr>
                <th className="p-3">Thời gian</th>
                <th className="p-3">Dụng cụ</th>
                <th className="p-3">Loại</th>
                <th className="p-3 text-right">Số lượng</th>
                <th className="p-3">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transactions.map((t) => (
                <tr key={t.AssetTxID}>
                  <td className="p-3 text-gray-500">{t.CreatedAt ? format(new Date(t.CreatedAt), 'dd/MM HH:mm') : '-'}</td>
                  <td className="p-3 font-bold">{t.AssetName}</td>
                  <td className="p-3 font-mono font-bold text-primary">{t.TransactionType}</td>
                  <td className="p-3 text-right font-bold">{t.Quantity}</td>
                  <td className="p-3 text-gray-600">{t.StaffName ? `${t.StaffName} — ` : ''}{t.Note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setTxModal(null)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-extrabold text-gray-900 flex items-center gap-2">
              <ShieldAlert size={18} className="text-primary" /> Biến động: {txModal.Name}
            </h3>
            <select
              value={txData.txType}
              onChange={(e) => setTxData({ ...txData, txType: e.target.value })}
              className="w-full p-3 border rounded-xl text-sm bg-white"
            >
              <option value="IMPORT">Nhập thêm dụng cụ</option>
              <option value="DAMAGE">Báo hỏng</option>
              <option value="LOST">Báo mất</option>
              <option value="RETURN">Hoàn trả về kho</option>
              <option value="ALLOCATE">Cấp phát khu vực</option>
            </select>
            <input
              type="number"
              min="1"
              value={txData.quantity}
              onChange={(e) => setTxData({ ...txData, quantity: Number(e.target.value) })}
              className="w-full p-3 border rounded-xl text-sm"
            />
            <input
              placeholder="Ghi chú lý do..."
              value={txData.note}
              onChange={(e) => setTxData({ ...txData, note: e.target.value })}
              className="w-full p-3 border rounded-xl text-sm"
            />
            <button
              onClick={() => txMutation.mutate({ assetId: txModal.AssetID, ...txData })}
              className="w-full py-3 bg-primary text-white font-bold rounded-xl text-sm"
            >
              Lưu biến động
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
