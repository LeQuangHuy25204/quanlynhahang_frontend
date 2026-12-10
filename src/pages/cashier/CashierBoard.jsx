import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import apiClient from '../../api/client';
import { RefreshCcw, CreditCard, ChevronRight, Bell, Utensils, Lock, Unlock, History, X } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

export default function CashierBoard() {
  const { staff } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('waiting'); // 'waiting' | 'all'
  const [openModal, setOpenModal] = useState(false);
  const [closeModal, setCloseModal] = useState(false);
  const [historyModal, setHistoryModal] = useState(false);
  const [openingCash, setOpeningCash] = useState('2000000');
  const [actualCash, setActualCash] = useState('');
  const [shiftNote, setShiftNote] = useState('');

  const { data: currentShift } = useQuery({
    queryKey: ['cashier-current-shift'],
    queryFn: () => apiClient.get('/cashier-shifts/current').then((res) => res.data),
    refetchInterval: 10000,
  });

  const { data: shiftHistory = [] } = useQuery({
    queryKey: ['cashier-shift-history'],
    queryFn: () => apiClient.get('/cashier-shifts/history').then((res) => res.data || []),
    enabled: historyModal,
  });

  const openShiftMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/cashier-shifts/open', payload),
    onSuccess: () => {
      toast.success('Đã mở ca thu ngân!');
      setOpenModal(false);
      setShiftNote('');
      queryClient.invalidateQueries({ queryKey: ['cashier-current-shift'] });
    },
    onError: (err) => toast.error(err?.message || 'Lỗi mở ca'),
  });

  const closeShiftMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/cashier-shifts/close', payload),
    onSuccess: (res) => {
      const v = res.data?.cashVariance || 0;
      toast.success(`Đã chốt ca thu ngân (Chênh lệch: ${new Intl.NumberFormat('vi-VN').format(v)}đ)!`);
      setCloseModal(false);
      setActualCash('');
      setShiftNote('');
      queryClient.invalidateQueries({ queryKey: ['cashier-current-shift'] });
      queryClient.invalidateQueries({ queryKey: ['cashier-shift-history'] });
    },
    onError: (err) => toast.error(err?.message || 'Lỗi chốt ca'),
  });

  // Cashier orders waiting for payment (Status = 3)
  const { data: waitingOrders = [], isLoading: loadingWaiting, refetch: refetchWaiting, isRefetching } = useQuery({
    queryKey: ['waitingPayments'],
    queryFn: () => apiClient.get('/orders?status=3').then(res => res.data),
    refetchInterval: 5000,
  });

  // All active orders of restaurant for proactive checkout
  const { data: allOrders = [], refetch: refetchAll } = useQuery({
    queryKey: ['orders'],
    queryFn: () => apiClient.get('/orders').then(res => res.data),
    refetchInterval: 10000,
  });

  const handleRefresh = () => {
    refetchWaiting();
    refetchAll();
  };

  // Calculate total for display roughly
  const calcRoughTotal = (lines) => {
    return lines.reduce((sum, line) => sum + (line.Status !== 3 ? (Number(line.Quantity) * Number(line.UnitPrice)) : 0), 0);
  };

  // Group orders by SessionID so 1 table session appears as 1 row
  const groupOrdersBySession = (orders) => {
    const map = new Map();
    for (const order of orders) {
      const validLines = (order.lines || []).filter((l) => l.Status !== 3);
      if (validLines.length === 0) continue;

      const key = order.SessionID || order.OrderID;
      if (!map.has(key)) {
        map.set(key, {
          ...order,
          sessionKey: key,
          orderIds: [order.OrderID],
          orderNumbers: [order.OrderNumber],
          allLines: [...validLines],
          hasWaitingPayment: order.Status === 3,
        });
      } else {
        const existing = map.get(key);
        existing.orderIds.push(order.OrderID);
        existing.orderNumbers.push(order.OrderNumber);
        existing.allLines.push(...validLines);
        if (order.Status === 3) existing.hasWaitingPayment = true;
      }
    }
    return Array.from(map.values());
  };

  if (loadingWaiting && !isRefetching) return <div className="p-10 text-center text-gray-500">Đang tải danh sách thu ngân...</div>;

  const groupedAllSessions = groupOrdersBySession(allOrders);
  const groupedWaitingSessions = groupedAllSessions.filter((s) =>
    waitingOrders.some((w) => (w.SessionID || w.OrderID) === s.sessionKey)
  );
  const displaySessions = activeTab === 'waiting' ? groupedWaitingSessions : groupedAllSessions;

  return (
    <div className="h-full max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Quầy Thu Ngân</h1>
          <p className="text-sm text-gray-500">Xử lý thanh toán và hóa đơn bàn ăn</p>
        </div>
        <button onClick={handleRefresh} className="p-2 bg-white rounded-full shadow-sm text-gray-500 hover:text-primary transition-colors">
          <RefreshCcw size={20} className={isRefetching ? 'animate-spin text-primary' : ''} />
        </button>
      </div>

      {/* Thanh Quản lý Ca Thu Ngân (Z-Report) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        {currentShift ? (
          <div className="text-xs space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-extrabold text-gray-900">Ca thu ngân #{currentShift.CashierShiftID} đang mở</span>
              <span className="text-gray-400">· Từ {format(new Date(currentShift.OpenedAt), 'HH:mm dd/MM')}</span>
            </div>
            <p className="text-gray-600">
              Quỹ đầu ca: <strong>{new Intl.NumberFormat('vi-VN').format(currentShift.OpeningCash)}đ</strong>
              {' · '}Tiền mặt dự kiến trong két: <strong className="text-primary">{new Intl.NumberFormat('vi-VN').format(currentShift.ExpectedCash)}đ</strong>
              {' · '}Đã thu {currentShift.totalOrders} đơn
            </p>
          </div>
        ) : (
          <div className="text-xs text-amber-800 font-semibold">
            Chưa mở ca thu ngân. Vui lòng mở ca để đối soát két tiền cuối ngày (Z-Report).
          </div>
        )}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryModal(true)}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 flex items-center gap-1.5"
          >
            <History size={14} /> Lịch sử Z-Report
          </button>
          {!currentShift ? (
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Unlock size={14} /> Mở ca thu ngân
            </button>
          ) : (
            <button
              type="button"
              onClick={() => { setActualCash(String(currentShift.ExpectedCash)); setCloseModal(true); }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Lock size={14} /> Chốt ca (Z-Report)
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-3 mb-6">
        <button
          onClick={() => setActiveTab('waiting')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
            activeTab === 'waiting'
              ? 'bg-warning text-white shadow-md shadow-warning/30'
              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Bell size={16} /> Yêu cầu thanh toán
          {groupedWaitingSessions.length > 0 && (
            <span className="bg-white text-warning text-xs px-2 py-0.5 rounded-full font-black">
              {groupedWaitingSessions.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
            activeTab === 'all'
              ? 'bg-primary text-white shadow-md shadow-primary/30'
              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Utensils size={16} /> Tất cả bàn đang phục vụ ({groupedAllSessions.length})
        </button>
      </div>

      <div className="space-y-4">
        {displaySessions.map(session => {
          const isWaiting = session.hasWaitingPayment;
          return (
            <div 
              key={session.sessionKey} 
              className={`bg-white rounded-2xl shadow-sm border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all cursor-pointer ${
                isWaiting ? 'border-warning/60 ring-2 ring-warning/20 hover:border-warning' : 'border-gray-200 hover:border-primary/40'
              }`} 
              onClick={() => navigate(`/cashier/checkout/${session.OrderID}`)}
            >
              
              <div className="flex items-center gap-4">
                <div className={`w-14 h-14 rounded-full flex flex-col items-center justify-center font-bold ${
                  isWaiting ? 'bg-warning/10 text-warning' : 'bg-blue-50 text-blue-600'
                }`}>
                  <CreditCard size={20} className="mb-0.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-gray-800">{session.TableName}</h3>
                    {isWaiting && (
                      <span className="bg-warning text-white text-[10px] font-bold px-2 py-0.5 rounded-md animate-pulse">
                        GỌI TÍNH TIỀN
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500">
                    {session.AreaName} · {session.orderIds.length} lượt gọi ({session.allLines.length} món)
                  </p>
                </div>
              </div>

              <div className="flex-1 md:text-center grid grid-cols-2 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Phiên / Mã đơn</p>
                  <p className="text-sm font-mono font-medium">
                    #{session.SessionID} ({session.orderNumbers.length > 1 ? `${session.orderNumbers.length} đơn` : session.OrderNumber})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Tạm tính</p>
                  <p className="text-sm font-bold text-primary">
                    {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(calcRoughTotal(session.allLines))}
                  </p>
                </div>
              </div>

              <div className="flex justify-end mt-2 md:mt-0">
                <button 
                  onClick={(e) => { e.stopPropagation(); navigate(`/cashier/checkout/${session.OrderID}`); }}
                  className={`flex items-center gap-2 text-white px-5 py-2.5 rounded-xl font-bold transition-all active:scale-95 ${
                    isWaiting ? 'bg-warning hover:bg-warning/90 shadow-md shadow-warning/20' : 'bg-primary hover:bg-primary/90'
                  }`}
                >
                  Thanh toán <ChevronRight size={18} />
                </button>
              </div>
            </div>
          );
        })}

        {displaySessions.length === 0 && (
          <div className="py-20 text-center flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50/50">
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-gray-300 mb-4">
              <CheckCircle size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-600">
              {activeTab === 'waiting' ? 'Không có bàn nào đang yêu cầu thanh toán' : 'Không có bàn nào đang phục vụ'}
            </h3>
            <p className="text-gray-400 text-sm mt-1">Danh sách sẽ tự động cập nhật khi có bàn mới.</p>
          </div>
        )}
      </div>

      {/* Modal Mở ca Thu ngân */}
      {openModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-1">Mở ca Thu ngân</h3>
            <p className="text-xs text-gray-500 mb-4">Nhập số tiền mặt đầu ca để bắt đầu phiên đối soát doanh thu.</p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-600">Tiền mặt đầu ca (VNĐ)</label>
                <input
                  type="number"
                  min={0}
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm font-bold"
                  placeholder="Ví dụ: 1000000"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-600">Ghi chú mở ca</label>
                <input
                  type="text"
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  placeholder="Ghi chú bàn giao đầu ca (nếu có)"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setOpenModal(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Hủy
              </button>
              <button
                onClick={() => openShiftMutation.mutate({ openingCash: Number(openingCash || 0), note: shiftNote })}
                disabled={openShiftMutation.isPending}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {openShiftMutation.isPending ? 'Đang mở...' : 'Xác nhận mở ca'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chốt ca Thu ngân (Z-Report) */}
      {closeModal && currentShift && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-1">Chốt ca Thu ngân (Z-Report)</h3>
            <p className="text-xs text-gray-500 mb-4">Đối chiếu tiền mặt thực tế trong két và doanh thu hệ thống ghi nhận trong ca.</p>
            <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm mb-4 border border-gray-200">
              <div className="flex justify-between">
                <span className="text-gray-500">Tiền đầu ca:</span>
                <span className="font-semibold text-gray-800">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(currentShift.OpeningCash || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Thu tiền mặt trong ca ({currentShift.totalOrders || 0} đơn):</span>
                <span className="font-semibold text-emerald-700">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format((currentShift.ExpectedCash || 0) - (currentShift.OpeningCash || 0))}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Chuyển khoản / QR:</span>
                <span className="font-semibold text-blue-700">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(currentShift.ExpectedBank || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Thẻ / VNPay:</span>
                <span className="font-semibold text-purple-700">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format((currentShift.ExpectedCard || 0) + (currentShift.ExpectedVNPay || 0))}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-200 font-bold text-base">
                <span className="text-gray-800">Tiền mặt lý thuyết phải có trong két:</span>
                <span className="text-primary">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(currentShift.ExpectedCash || 0)}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-600">Tiền mặt thực tế kiểm đếm (VNĐ) *</label>
                <input
                  type="number"
                  min={0}
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm font-bold"
                  placeholder="Nhập tổng tiền mặt đếm được"
                />
                {actualCash !== '' && (
                  <p className={`text-xs font-bold mt-1 ${Number(actualCash) - (currentShift.ExpectedCash || 0) === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    Chênh lệch: {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(actualCash) - (currentShift.ExpectedCash || 0))}
                  </p>
                )}
              </div>
              <div>
                <label className="text-xs font-bold text-gray-600">Ghi chú chốt ca / Giải trình chênh lệch</label>
                <input
                  type="text"
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  placeholder="Nhập ghi chú bàn giao cuối ca"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setCloseModal(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Hủy
              </button>
              <button
                onClick={() => closeShiftMutation.mutate({ actualCash: Number(actualCash || 0), note: shiftNote })}
                disabled={closeShiftMutation.isPending || actualCash === ''}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {closeShiftMutation.isPending ? 'Đang chốt...' : 'Xác nhận chốt ca'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lịch sử Chốt ca (Z-Report History) */}
      {historyModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[85vh] flex flex-col p-6 shadow-xl border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-800">Lịch sử Chốt ca (Z-Report)</h3>
                <p className="text-xs text-gray-500">Theo dõi các ca làm việc của thu ngân và độ lệch két tiền mặt</p>
              </div>
              <button
                onClick={() => setHistoryModal(false)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
              >
                Đóng
              </button>
            </div>
            <div className="overflow-auto flex-1 border border-gray-100 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-gray-50 text-gray-500 font-bold uppercase sticky top-0">
                  <tr>
                    <th className="p-3">Ca</th>
                    <th className="p-3">Nhân viên mở / chốt</th>
                    <th className="p-3">Thời gian</th>
                    <th className="p-3 text-right">Đầu ca</th>
                    <th className="p-3 text-right">Lý thuyết</th>
                    <th className="p-3 text-right">Thực tế</th>
                    <th className="p-3 text-right">Chênh lệch</th>
                    <th className="p-3">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {shiftHistory.map((s) => (
                    <tr key={s.CashierShiftID} className="hover:bg-gray-50">
                      <td className="p-3 font-bold text-gray-700">#{s.CashierShiftID}</td>
                      <td className="p-3">
                        <div className="font-semibold text-gray-800">{s.OpenedByName}</div>
                        {s.ClosedByName && <div className="text-gray-400">Chốt: {s.ClosedByName}</div>}
                      </td>
                      <td className="p-3 text-gray-600">
                        <div>Mở: {s.OpenedAt ? new Date(s.OpenedAt).toLocaleString('vi-VN') : '-'}</div>
                        {s.ClosedAt && <div className="text-gray-400">Đóng: {new Date(s.ClosedAt).toLocaleString('vi-VN')}</div>}
                      </td>
                      <td className="p-3 text-right font-medium">{new Intl.NumberFormat('vi-VN').format(s.OpeningCash || 0)}đ</td>
                      <td className="p-3 text-right font-medium">{new Intl.NumberFormat('vi-VN').format(s.ExpectedCash || 0)}đ</td>
                      <td className="p-3 text-right font-bold">{s.ActualCash !== null && s.ActualCash !== undefined ? `${new Intl.NumberFormat('vi-VN').format(s.ActualCash)}đ` : '-'}</td>
                      <td className={`p-3 text-right font-bold ${Number(s.CashVariance || 0) === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {s.Status === 'CLOSED' ? `${new Intl.NumberFormat('vi-VN').format(s.CashVariance || 0)}đ` : '-'}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold ${s.Status === 'OPEN' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-700'}`}>
                          {s.Status === 'OPEN' ? 'Đang mở' : 'Đã chốt'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {shiftHistory.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">Chưa có lịch sử ca thu ngân nào.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CheckCircle = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
    <polyline points="22 4 12 14.01 9 11.01"></polyline>
  </svg>
);
