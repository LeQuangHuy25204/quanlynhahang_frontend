import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { formatDistanceToNowStrict, format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Printer, X, AlertTriangle, Check, XCircle } from 'lucide-react';

export default function OrderBoard() {
  const { staff } = useAuthStore();
  const [now, setNow] = useState(Date.now());
  const [kitchenTicket, setKitchenTicket] = useState(null);
  const isManager = staff?.roleCode === 'BranchManager' || staff?.roleCode === 'RestaurantAdmin';

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const { data: orders = [], isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['staffOrders', staff?.branchId],
    queryFn: () => apiClient.get(`/orders?branchId=${staff?.branchId}`).then(res => res.data),
    refetchInterval: 5000,
  });

  const handleUpdateStatus = async (orderLineId, status) => {
    try {
      await apiClient.put(`/orders/lines/${orderLineId}/status`, { status });
      toast.success('Đã cập nhật trạng thái món');
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi cập nhật trạng thái');
    }
  };

  // Khi bấm "In phiếu bếp và chế biến" ở cột Đã xác nhận:
  // 1. Chuyển trạng thái món sang 4 (Đang chế biến)
  // 2. Mở Modal hiển thị Phiếu bếp để nhân viên có thể bấm In
  const handlePrintAndCook = async (line) => {
    try {
      await apiClient.put(`/orders/lines/${line.OrderLineID}/status`, { status: 4 });
      setKitchenTicket({
        ...line,
        printedAt: new Date(),
        staffName: staff?.fullName || staff?.username || 'Nhân viên',
      });
      toast.success(`Đã chuyển "${line.MenuItemName}" sang Đang chế biến & tạo phiếu bếp!`);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi chuyển trạng thái chế biến');
    }
  };

  const handleCancelLine = async (orderLineId, itemName, defaultReason = 'Hết nguyên liệu', lineStatus = 0) => {
    const isCookingOrLater = [4, 5, 6].includes(Number(lineStatus));
    const cleanDefault = String(defaultReason || 'Hết nguyên liệu').replace(/^\[YC_HUY\]\s*/i, '');

    if (isCookingOrLater && !isManager) {
      const reason = prompt(
        `Món "${itemName}" đã chuyển sang chế biến. Chỉ Quản lý mới được duyệt hủy.\nNhập lý do để gửi yêu cầu lên Quản lý chi nhánh / Quản lý nhà hàng:`,
        cleanDefault
      );
      if (reason === null) return;
      if (!reason.trim()) {
        toast.error('Vui lòng nhập lý do hủy món để trình Quản lý duyệt.');
        return;
      }
      try {
        await apiClient.post(`/orders/lines/${orderLineId}/staff-request-cancel`, {
          cancelReason: reason.trim(),
        });
        toast.success(`Đã gửi yêu cầu hủy món "${itemName}" lên Quản lý duyệt!`);
        refetch();
      } catch (err) {
        toast.error(err.message || 'Lỗi gửi yêu cầu hủy món lên Quản lý');
      }
      return;
    }

    const reason = prompt(`Nhập lý do hủy món "${itemName}" (Bắt buộc):`, cleanDefault);
    if (reason === null) return;
    if (!reason.trim()) {
      toast.error('Vui lòng nhập lý do hủy món.');
      return;
    }
    try {
      await apiClient.patch(`/orders/lines/${orderLineId}/cancel`, {
        cancelReason: reason.trim(),
      });
      toast.success(`Đã hủy món "${itemName}"`);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi hủy món');
    }
  };

  const handleRejectCancelRequest = async (orderLineId, itemName) => {
    try {
      await apiClient.patch(`/orders/lines/${orderLineId}/reject-cancel`);
      toast.info(`Đã từ chối yêu cầu hủy và giữ nguyên món "${itemName}"`);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi từ chối yêu cầu hủy');
    }
  };

  const handleWeightInput = async (orderLineId) => {
    const weight = prompt('Nhập khối lượng thực tế (kg):', '1.0');
    if (!weight) return;
    if (isNaN(Number(weight)) || Number(weight) <= 0) {
      toast.error('Khối lượng không hợp lệ');
      return;
    }

    try {
      await apiClient.put(`/orders/lines/${orderLineId}/weight`, { quantity: Number(weight) });
      toast.success('Đã cập nhật khối lượng và chuyển sang cột Đã xác nhận');
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi cập nhật khối lượng');
    }
  };

  if (isLoading && !isRefetching) {
    return <div className="p-10 text-center text-text-tertiary">Đang tải dữ liệu bếp...</div>;
  }

  let allLines = [];
  orders.forEach(order => {
    order.lines.forEach(line => {
      if (line.Status !== 3) {
        allLines.push({
          ...line,
          OrderNumber: order.OrderNumber,
          TableName: order.TableName,
          AreaName: order.AreaName,
          CreatedAt: line.CreatedAt || order.CreatedAt,
        });
      }
    });
  });

  allLines.sort((a, b) => new Date(a.CreatedAt) - new Date(b.CreatedAt));

  const getTimeText = (dateString) => {
    if (!dateString) return 'vừa xong';
    const diff = formatDistanceToNowStrict(new Date(dateString), { locale: vi, addSuffix: false });
    if (diff.includes('giây')) return 'vừa xong';
    return diff;
  };

  const formatCancelReason = (reason) =>
    String(reason || '').replace(/^\[YC_HUY\]\s*/i, '').trim() || 'Khách yêu cầu hủy món';

  // 4 CỘT TRẠNG THÁI RÕ RÀNG:
  // Cột 1: Chờ xác nhận (0: Chờ xác nhận, 1: Chờ cân)
  const pendingLines = allLines.filter(l => l.Status === 0 || l.Status === 1);
  // Cột 2: Đã xác nhận (2: Đã xác nhận)
  const confirmedLines = allLines.filter(l => l.Status === 2);
  // Cột 3: Đang chế biến (4: Đang chế biến)
  const cookingLines = allLines.filter(l => l.Status === 4);
  // Cột 4: Sẵn sàng phục vụ (5: Chờ phục vụ / Sẵn sàng phục vụ)
  const readyLines = allLines.filter(l => l.Status === 5);

  const renderCancelRequestAlert = (line) => {
    if (!line.CancelRequested) return null;
    const reasonText = formatCancelReason(line.CancelReason);
    const isCookingOrLater = [4, 5, 6].includes(Number(line.Status));
    const canApprove = !isCookingOrLater || isManager;

    return (
      <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-red-700 mb-1">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{isCookingOrLater ? 'Chờ Quản lý duyệt hủy món!' : 'Khách yêu cầu hủy món!'}</span>
        </div>
        <p className="text-red-600 italic mb-2">Lý do: "{reasonText}"</p>
        {canApprove ? (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => handleCancelLine(line.OrderLineID, line.MenuItemName, reasonText, line.Status)}
              className="flex-1 py-1.5 px-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg flex items-center justify-center gap-1 transition-colors"
            >
              <Check size={12} /> Duyệt hủy
            </button>
            <button
              type="button"
              onClick={() => handleRejectCancelRequest(line.OrderLineID, line.MenuItemName)}
              className="flex-1 py-1.5 px-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-bold rounded-lg flex items-center justify-center gap-1 transition-colors"
            >
              <XCircle size={12} /> Giữ món
            </button>
          </div>
        ) : (
          <p className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
            ⏳ Đang chờ Quản lý chi nhánh / Quản lý nhà hàng phê duyệt
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col p-4 bg-bg-page overflow-hidden">
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 overflow-x-auto overflow-y-hidden pb-2">

        {/* CỘT 1: CHỜ XÁC NHẬN */}
        <div className="min-w-[270px] bg-white rounded-[20px] border border-border flex flex-col shadow-sm overflow-hidden">
          <div className="p-4 flex items-center justify-between border-b border-border/50">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#3b82f6]"></div>
              <h2 className="text-[15px] font-extrabold text-text-primary">Chờ xác nhận</h2>
            </div>
            <span className="w-6 h-6 rounded-full bg-blue-50 flex items-center justify-center text-[11px] font-bold text-[#3b82f6]">
              {pendingLines.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {pendingLines.map(line => (
              <div
                key={line.OrderLineID}
                className={`bg-white border-[1.5px] rounded-[16px] p-4 shadow-sm relative ${
                  line.CancelRequested
                    ? 'border-red-400 ring-2 ring-red-100'
                    : line.Status === 1
                    ? 'border-[#f97316]/40'
                    : 'border-border'
                }`}
              >
                {line.Status === 1 && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#f97316] mb-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#f97316]"></div>
                    Chờ cân
                  </div>
                )}

                <div className="flex justify-between items-end mb-3">
                  <span className="font-bold text-[14px] text-text-primary">
                    {line.TableName?.startsWith('Bàn') ? line.TableName : `Bàn ${line.TableName}`}
                  </span>
                  <span className="text-[12px] font-medium text-text-tertiary">
                    {getTimeText(line.CreatedAt)}
                  </span>
                </div>

                {renderCancelRequestAlert(line)}

                <div className="mb-4">
                  <h3 className="font-extrabold text-[15px] text-text-primary leading-snug">
                    {Number(line.Quantity) > 0 ? Number(line.Quantity) : '?'} {line.IsWeightBased ? 'kg' : '×'} {line.MenuItemName}
                  </h3>
                  {line.GuestName && (
                    <p className="text-[11px] font-semibold text-primary mt-1">Khách: {line.GuestName}</p>
                  )}
                  {line.Status === 1 && (
                    <p className="text-[12px] font-medium text-[#f97316] mt-1">Món theo cân - cần nhập số cân thực tế</p>
                  )}
                  {line.Note && (
                    <p className="text-[12px] font-medium text-text-secondary mt-1">Ghi chú: "{line.Note}"</p>
                  )}
                </div>

                {line.Status === 1 ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleCancelLine(line.OrderLineID, line.MenuItemName)}
                      className="px-3 py-2.5 border border-red-200 text-red-600 hover:bg-red-50 text-[12px] font-bold rounded-xl transition-all active:scale-95"
                    >
                      Hủy
                    </button>
                    <button
                      onClick={() => handleWeightInput(line.OrderLineID)}
                      className="flex-1 py-2.5 bg-[#f97316] hover:bg-[#ea580c] text-white text-[13px] font-bold rounded-xl transition-all shadow-sm active:scale-95"
                    >
                      Nhập số cân
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleCancelLine(line.OrderLineID, line.MenuItemName)}
                      className="px-3 py-2.5 border border-red-200 text-red-600 hover:bg-red-50 text-[12px] font-bold rounded-xl transition-all active:scale-95"
                    >
                      Hủy
                    </button>
                    <button
                      onClick={() => handleUpdateStatus(line.OrderLineID, 2)}
                      className="flex-1 py-2.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-[13px] font-bold rounded-xl transition-all shadow-sm active:scale-95"
                    >
                      Xác nhận
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* CỘT 2: ĐÃ XÁC NHẬN */}
        <div className="min-w-[270px] bg-white rounded-[20px] border border-border flex flex-col shadow-sm overflow-hidden">
          <div className="p-4 flex items-center justify-between border-b border-border/50">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#6366f1]"></div>
              <h2 className="text-[15px] font-extrabold text-text-primary">Đã xác nhận</h2>
            </div>
            <span className="w-6 h-6 rounded-full bg-indigo-50 flex items-center justify-center text-[11px] font-bold text-[#6366f1]">
              {confirmedLines.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {confirmedLines.map(line => (
              <div
                key={line.OrderLineID}
                className={`bg-white border-[1.5px] rounded-[16px] p-4 shadow-sm ${
                  line.CancelRequested ? 'border-red-400 ring-2 ring-red-100' : 'border-indigo-200/80'
                }`}
              >
                <div className="flex justify-between items-end mb-3">
                  <span className="font-bold text-[14px] text-text-primary">
                    {line.TableName?.startsWith('Bàn') ? line.TableName : `Bàn ${line.TableName}`}
                  </span>
                  <span className="text-[12px] font-medium text-text-tertiary">
                    {getTimeText(line.CreatedAt)}
                  </span>
                </div>

                {renderCancelRequestAlert(line)}

                <div className="mb-4">
                  <h3 className="font-extrabold text-[15px] text-text-primary leading-snug">
                    {Number(line.Quantity)} {line.IsWeightBased ? 'kg ×' : '×'} {line.MenuItemName}
                  </h3>
                  {line.GuestName && (
                    <p className="text-[11px] font-semibold text-primary mt-1">Khách: {line.GuestName}</p>
                  )}
                  {line.Note && (
                    <p className="text-[12px] font-medium text-text-secondary mt-1">Ghi chú: "{line.Note}"</p>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleCancelLine(line.OrderLineID, line.MenuItemName)}
                    className="px-3 py-2.5 border border-red-200 text-red-600 hover:bg-red-50 text-[12px] font-bold rounded-xl transition-all active:scale-95"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={() => handlePrintAndCook(line)}
                    className="flex-1 py-2.5 px-3 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-[12.5px] font-bold rounded-xl transition-all shadow-sm active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <Printer size={15} className="shrink-0" />
                    <span>In phiếu bếp và chế biến</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CỘT 3: ĐANG CHẾ BIẾN */}
        <div className="min-w-[270px] bg-white rounded-[20px] border border-border flex flex-col shadow-sm overflow-hidden">
          <div className="p-4 flex items-center justify-between border-b border-border/50">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]"></div>
              <h2 className="text-[15px] font-extrabold text-text-primary">Đang chế biến</h2>
            </div>
            <span className="w-6 h-6 rounded-full bg-amber-50 flex items-center justify-center text-[11px] font-bold text-[#f59e0b]">
              {cookingLines.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {cookingLines.map(line => (
              <div
                key={line.OrderLineID}
                className={`bg-white border-[1.5px] rounded-[16px] p-4 shadow-sm ${
                  line.CancelRequested ? 'border-red-400 ring-2 ring-red-100' : 'border-border'
                }`}
              >
                <div className="flex justify-between items-end mb-3">
                  <span className="font-bold text-[14px] text-text-primary">
                    {line.TableName?.startsWith('Bàn') ? line.TableName : `Bàn ${line.TableName}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setKitchenTicket({
                          ...line,
                          printedAt: new Date(),
                          staffName: staff?.fullName || staff?.username || 'Nhân viên',
                        })
                      }
                      className="text-[11px] font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                      title="Xem lại phiếu bếp"
                    >
                      <Printer size={12} /> Phiếu bếp
                    </button>
                    <span className="text-[12px] font-medium text-text-tertiary">
                      {getTimeText(line.CreatedAt)}
                    </span>
                  </div>
                </div>

                {renderCancelRequestAlert(line)}

                <div className="mb-4">
                  <h3 className="font-extrabold text-[15px] text-text-primary leading-snug">
                    {Number(line.Quantity)} {line.IsWeightBased ? 'kg ×' : '×'} {line.MenuItemName}
                  </h3>
                  {line.GuestName && (
                    <p className="text-[11px] font-semibold text-primary mt-1">Khách: {line.GuestName}</p>
                  )}
                  {line.Note && (
                    <p className="text-[12px] font-medium text-text-secondary mt-1">Ghi chú: "{line.Note}"</p>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleCancelLine(line.OrderLineID, line.MenuItemName, 'Khách báo hủy / Lỗi bếp', line.Status)}
                    className="px-3 py-2.5 border border-red-200 text-red-600 hover:bg-red-50 text-[12px] font-bold rounded-xl transition-all active:scale-95"
                    title={isManager ? 'Quản lý hủy món' : 'Xin Quản lý duyệt hủy món'}
                  >
                    {isManager ? 'Hủy' : 'Xin QL hủy'}
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(line.OrderLineID, 5)}
                    className="flex-1 py-2.5 bg-[#f59e0b] hover:bg-[#d97706] text-white text-[13px] font-bold rounded-xl transition-all shadow-sm active:scale-95"
                  >
                    Đánh dấu xong
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CỘT 4: SẴN SÀNG PHỤC VỤ */}
        <div className="min-w-[270px] bg-bg-page rounded-[20px] border border-border flex flex-col overflow-hidden">
          <div className="p-4 flex items-center justify-between border-b border-border/50 bg-white">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#10b981]"></div>
              <h2 className="text-[15px] font-extrabold text-text-primary">Sẵn sàng phục vụ</h2>
            </div>
            <span className="w-6 h-6 rounded-full bg-emerald-50 flex items-center justify-center text-[11px] font-bold text-[#10b981]">
              {readyLines.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {readyLines.map(line => (
              <div
                key={line.OrderLineID}
                className={`bg-white border-[1.5px] rounded-[16px] p-4 shadow-sm ${
                  line.CancelRequested ? 'border-red-400 ring-2 ring-red-100' : 'border-border'
                }`}
              >
                <div className="flex justify-between items-end mb-3">
                  <span className="font-bold text-[14px] text-text-primary">
                    {line.TableName?.startsWith('Bàn') ? line.TableName : `Bàn ${line.TableName}`}
                  </span>
                  <span className="text-[12px] font-bold text-[#10b981]">Nấu xong</span>
                </div>

                {renderCancelRequestAlert(line)}

                <div className="mb-4">
                  <h3 className="font-extrabold text-[15px] text-text-primary leading-snug">
                    {Number(line.Quantity)} {line.IsWeightBased ? 'kg ×' : '×'} {line.MenuItemName}
                  </h3>
                  {line.GuestName && (
                    <p className="text-[11px] font-semibold text-primary mt-1">Khách: {line.GuestName}</p>
                  )}
                  {line.Note && (
                    <p className="text-[12px] font-medium text-text-secondary mt-1">Ghi chú: "{line.Note}"</p>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleCancelLine(line.OrderLineID, line.MenuItemName, 'Khách báo hủy / Lỗi bếp', line.Status)}
                    className="px-3 py-2.5 border border-red-200 text-red-600 hover:bg-red-50 text-[12px] font-bold rounded-xl transition-all active:scale-95"
                    title={isManager ? 'Quản lý hủy món' : 'Xin Quản lý duyệt hủy món'}
                  >
                    {isManager ? 'Hủy' : 'Xin QL hủy'}
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(line.OrderLineID, 6)}
                    className="flex-1 py-2.5 bg-transparent border-2 border-[#10b981] text-[#10b981] hover:bg-[#10b981]/10 text-[13px] font-bold rounded-xl transition-all active:scale-95"
                  >
                    Đã phục vụ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* MODAL HIỂN THỊ PHIẾU BẾP (CÓ THỂ IN) */}
      {kitchenTicket && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-gray-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-5 py-3.5 bg-gray-900 text-white print:hidden">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Printer size={17} />
                <span>Phiếu chế biến nhà bếp</span>
              </div>
              <button
                onClick={() => setKitchenTicket(null)}
                className="p-1 rounded-full hover:bg-white/10 text-gray-300"
              >
                <X size={18} />
              </button>
            </div>

            {/* Nội dung phiếu in nhiệt 80mm */}
            <div id="kitchen-ticket-printable" className="p-6 bg-white text-gray-900 font-mono text-sm space-y-3">
              <div className="text-center border-b-2 border-dashed border-gray-300 pb-3">
                <p className="text-xs font-bold uppercase tracking-widest text-gray-500">NHÀ HÀNG BBQ HUY BẢO</p>
                <h3 className="text-lg font-black uppercase mt-0.5">PHIẾU CHẾ BIẾN BẾP</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Mã phiếu: #{kitchenTicket.OrderLineID} · Đơn: {kitchenTicket.OrderNumber}
                </p>
              </div>

              <div className="space-y-1.5 text-xs border-b-2 border-dashed border-gray-300 pb-3">
                <div className="flex justify-between">
                  <span className="text-gray-500">Vị trí bàn:</span>
                  <span className="font-extrabold text-sm text-gray-900">
                    {kitchenTicket.TableName?.startsWith('Bàn') ? kitchenTicket.TableName : `Bàn ${kitchenTicket.TableName}`}
                    {kitchenTicket.AreaName ? ` (${kitchenTicket.AreaName})` : ''}
                  </span>
                </div>
                {kitchenTicket.GuestName && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Khách gọi:</span>
                    <span className="font-bold">{kitchenTicket.GuestName}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-500">Người chuyển bếp:</span>
                  <span className="font-bold">{kitchenTicket.staffName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Thời gian in:</span>
                  <span className="font-semibold">
                    {format(kitchenTicket.printedAt || new Date(), 'HH:mm:ss - dd/MM/yyyy')}
                  </span>
                </div>
              </div>

              <div className="py-2">
                <div className="flex justify-between items-baseline text-xs text-gray-500 mb-1 font-bold">
                  <span>TÊN MÓN CHẾ BIẾN</span>
                  <span>SỐ LƯỢNG</span>
                </div>
                <div className="flex justify-between items-start gap-3 pt-1">
                  <span className="font-black text-base text-gray-900 leading-snug">
                    {kitchenTicket.MenuItemName}
                  </span>
                  <span className="font-black text-base bg-gray-100 px-2.5 py-0.5 rounded-md whitespace-nowrap">
                    {Number(kitchenTicket.Quantity)} {kitchenTicket.IsWeightBased ? 'kg' : 'phần'}
                  </span>
                </div>
                {kitchenTicket.Note && (
                  <div className="mt-2.5 p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <b>Ghi chú bếp:</b> {kitchenTicket.Note}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-4 bg-gray-50 border-t border-gray-200 flex gap-2.5 print:hidden">
              <button
                type="button"
                onClick={() => setKitchenTicket(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 font-bold text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors"
              >
                <Printer size={15} /> In phiếu bếp
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
