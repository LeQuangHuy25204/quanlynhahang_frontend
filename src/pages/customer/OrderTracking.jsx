import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSessionStore } from '../../store/sessionStore';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Clock, RefreshCcw, CheckCircle, Flame, XCircle, FileText, Utensils, CreditCard, Wallet, X, QrCode, BellRing, User } from 'lucide-react';
import { format } from 'date-fns';
import { groupInvoiceLinesByParticipant } from '../../utils/invoiceGroup';
import { getSocket, joinSessionRoom } from '../../utils/socket';

export default function OrderTracking() {
  const { sessionToken, sessionId, table } = useSessionStore();
  const navigate = useNavigate();
  const [isRequesting, setIsRequesting] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [showMomoQr, setShowMomoQr] = useState(false);
  const [momoTx, setMomoTx] = useState(null);
  const [isCreatingMomo, setIsCreatingMomo] = useState(false);
  const [isConfirmingMomo, setIsConfirmingMomo] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [selectedPromotionId, setSelectedPromotionId] = useState(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isRedirectingVnpay, setIsRedirectingVnpay] = useState(false);
  const [requestingCancelId, setRequestingCancelId] = useState(null);
  const [callingStaff, setCallingStaff] = useState(false);
  const [supportPromptLine, setSupportPromptLine] = useState(null);

  const { data: order, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['orderTracking', sessionToken],
    queryFn: () => apiClient.get(`/orders/tracking/${sessionToken}`).then(res => res.data),
    refetchInterval: 5000,
    enabled: !!sessionToken
  });

  useEffect(() => {
    if (!sessionToken) return;
    const socket = getSocket();
    joinSessionRoom(sessionToken);
    const onLiveUpdate = () => refetch();
    socket.on('order:created', onLiveUpdate);
    socket.on('orderline:updated', onLiveUpdate);
    return () => {
      socket.off('order:created', onLiveUpdate);
      socket.off('orderline:updated', onLiveUpdate);
    };
  }, [sessionToken, refetch]);

  useEffect(() => {
    if (!showPayModal || !showMomoQr || !momoTx?.txnRef || !sessionToken) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiClient.post('/payments/vnpay/status', {
          txnRef: momoTx.txnRef,
          sessionToken,
        });
        if (res.data?.status === 'SUCCESS') {
          clearInterval(timer);
          toast.success('Đã nhận chuyển khoản MB Bank (SePay) thành công!');
          setShowPayModal(false);
          navigate(`/customer/payment-result?txnRef=${encodeURIComponent(momoTx.txnRef)}&sig=1&code=00&provider=SEPAY`);
        }
      } catch {
        // Bỏ qua lỗi poll tạm thời
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [showPayModal, showMomoQr, momoTx?.txnRef, sessionToken, navigate]);

  if (isLoading && !isRefetching) {
    return <div className="p-10 text-center text-gray-500 flex flex-col items-center gap-3 mt-20"><RefreshCcw className="animate-spin text-primary" /> Đang tải dữ liệu...</div>;
  }

  if (!order || !order.lines || order.lines.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 mt-20">
        <FileText size={48} className="text-gray-300 mb-4" />
        <p className="text-gray-500 mb-6 text-center">Bạn chưa gọi món nào.</p>
        <button onClick={() => navigate('/customer/menu')} className="px-6 py-2 bg-primary/10 text-primary font-medium rounded-full">
          Xem thực đơn
        </button>
      </div>
    );
  }

  const handleOpenPaymentModal = async () => {
    setShowPayModal(true);
    setShowMomoQr(false);
    setMomoTx(null);
    setSelectedPromotionId(null);
    setIsLoadingPreview(true);
    try {
      const res = await apiClient.post('/payments/customer/preview', { sessionToken });
      setPreviewData(res.data);
      setSelectedPromotionId(res.data?.appliedPromotionId ?? 0);
    } catch (err) {
      toast.error(err.message || 'Chưa thể xem hóa đơn tạm tính.');
      setPreviewData(null);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleSelectPromotion = async (promoId) => {
    setSelectedPromotionId(promoId);
    setShowMomoQr(false);
    setMomoTx(null);
    try {
      const res = await apiClient.post('/payments/customer/preview', {
        sessionToken,
        promotionId: promoId,
      });
      setPreviewData(res.data);
    } catch (err) {
      toast.error(err.message || 'Không thể áp dụng khuyến mãi này.');
    }
  };

  const handleOpenMomoQr = async () => {
    setIsCreatingMomo(true);
    try {
      const res = await apiClient.post('/payments/sepay/create', {
        sessionToken,
        promotionId: selectedPromotionId ?? previewData?.appliedPromotionId ?? 0,
      });
      setMomoTx(res.data);
      setShowMomoQr(true);
      toast.success('Đã tạo mã VietQR MB Bank (SePay)!');
    } catch (err) {
      toast.error(err.message || 'Không thể tạo mã QR chuyển khoản SePay.');
    } finally {
      setIsCreatingMomo(false);
    }
  };

  const handleConfirmMomoSandbox = async () => {
    if (!momoTx?.txnRef || isConfirmingMomo) return;
    setIsConfirmingMomo(true);
    try {
      await apiClient.post('/payments/momo/confirm', {
        txnRef: momoTx.txnRef,
        sessionToken,
      });
      toast.success('Thanh toán Ví điện tử MoMo thành công!');
      setShowPayModal(false);
      navigate(`/customer/payment-result?txnRef=${encodeURIComponent(momoTx.txnRef)}&sig=1&code=00&provider=MOMO`);
    } catch (err) {
      toast.error(err.message || 'Không thể xác nhận giao dịch MoMo.');
    } finally {
      setIsConfirmingMomo(false);
    }
  };

  const handleRequestPayment = async () => {
    if (!window.confirm('Bạn có chắc chắn muốn gọi thu ngân thanh toán tại quầy?')) return;
    setIsRequesting(true);
    try {
      await apiClient.post(`/orders/${order.OrderID}/request-payment`, {
        sessionToken,
        promotionId: selectedPromotionId ?? previewData?.appliedPromotionId ?? null,
      });
      toast.success('Đã gửi yêu cầu thanh toán tới thu ngân.');
      setShowPayModal(false);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi yêu cầu thanh toán');
    } finally {
      setIsRequesting(false);
    }
  };

  const handlePayWithVnpay = async () => {
    if (isRedirectingVnpay) return;
    setIsRedirectingVnpay(true);
    try {
      const res = await apiClient.post('/payments/vnpay/create', {
        sessionToken,
        promotionId: selectedPromotionId ?? previewData?.appliedPromotionId ?? 0,
      });
      if (res.data?.paymentUrl) {
        window.location.assign(res.data.paymentUrl);
      } else {
        throw new Error('Không nhận được liên kết thanh toán VNPay.');
      }
    } catch (err) {
      toast.error(err.message || 'Không thể khởi tạo thanh toán VNPay.');
      setIsRedirectingVnpay(false);
    }
  };

  const handleCallStaffSupport = async (reasonText = 'Khách cần nhân viên hỗ trợ tại bàn') => {
    if (callingStaff) return;
    setCallingStaff(true);
    try {
      const res = await apiClient.post('/sessions/call-staff', {
        sessionToken,
        reason: reasonText,
      });
      toast.success(res.message || 'Đã gọi nhân viên! Nhân viên sẽ đến bàn hỗ trợ bạn ngay.');
      setSupportPromptLine(null);
    } catch (err) {
      toast.error(err.message || 'Không thể gửi yêu cầu gọi nhân viên.');
    } finally {
      setCallingStaff(false);
    }
  };

  const handleCustomerRequestCancelLine = async (line) => {
    if (line.Status === 4 || line.Status === 5 || line.Status === 6) {
      const statusMsg =
        line.Status === 4
          ? `Món "${line.MenuItemName}" hiện đang được bếp chế biến nên không thể hủy trực tiếp trên hệ thống. Vui lòng liên hệ gọi nhân viên để được hỗ trợ!`
          : line.Status === 5
          ? `Món "${line.MenuItemName}" đã chế biến xong và đang chờ mang ra bàn nên không thể hủy. Vui lòng liên hệ gọi nhân viên để được hỗ trợ!`
          : `Món "${line.MenuItemName}" đã được phục vụ ra bàn nên không thể hủy. Vui lòng liên hệ gọi nhân viên để được hỗ trợ!`;
      toast.error(statusMsg);
      setSupportPromptLine({ line, statusMsg });
      return;
    }

    // Nếu món đang ở trạng thái Chờ xác nhận (0) hoặc Chờ cân (1) -> Cho phép khách HỦY TRỰC TIẾP
    if (line.Status === 0 || line.Status === 1) {
      if (!window.confirm(`Bạn có chắc chắn muốn hủy món "${line.MenuItemName}" không?`)) return;
      setRequestingCancelId(line.OrderLineID);
      try {
        const res = await apiClient.post(`/orders/lines/${line.OrderLineID}/request-cancel`, {
          sessionToken,
          cancelReason: 'Khách tự hủy món khi chờ xác nhận',
        });
        toast.success(res.message || `Đã hủy món "${line.MenuItemName}" thành công!`);
        refetch();
      } catch (err) {
        toast.error(err.message || 'Không thể hủy món.');
      } finally {
        setRequestingCancelId(null);
      }
      return;
    }

    // Nếu món đã ở trạng thái Đã xác nhận (2) -> Gửi yêu cầu hủy kèm lý do xuống nhân viên
    const reason = window.prompt(
      `Món "${line.MenuItemName}" đã được nhân viên xác nhận.\nNhập lý do gửi yêu cầu hủy món tới nhân viên:`,
      'Đổi món / Gọi nhầm'
    );
    if (reason === null) return;
    setRequestingCancelId(line.OrderLineID);
    try {
      const res = await apiClient.post(`/orders/lines/${line.OrderLineID}/request-cancel`, {
        sessionToken,
        cancelReason: reason || 'Khách yêu cầu hủy món',
      });
      toast.success(res.message || `Đã gửi yêu cầu hủy món "${line.MenuItemName}" tới nhân viên!`);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Không thể gửi yêu cầu hủy món.');
    } finally {
      setRequestingCancelId(null);
    }
  };

  const calculateTotal = () => {
    return order.lines.reduce((total, line) => {
      if (line.Status === 3) return total; // Exclude cancelled
      return total + (Number(line.Quantity) * Number(line.UnitPrice));
    }, 0);
  };

  // Group lines by status roughly
  const statusColors = {
    0: 'bg-yellow-100 text-yellow-700 border-yellow-200',  // Wait Confirm
    1: 'bg-purple-100 text-purple-700 border-purple-200',  // Wait Weigh
    2: 'bg-blue-100 text-blue-700 border-blue-200',        // Confirmed
    3: 'bg-red-100 text-red-700 border-red-200',           // Cancelled
    4: 'bg-orange-100 text-orange-700 border-orange-200',  // Cooking
    5: 'bg-teal-100 text-teal-700 border-teal-200',        // Ready
    6: 'bg-green-100 text-green-700 border-green-200',     // Served
  };

  const statusLabels = {
    0: 'Chờ xác nhận',
    1: 'Chờ cân',
    2: 'Đã xác nhận',
    3: 'Đã hủy',
    4: 'Đang chế biến',
    5: 'Chờ phục vụ',
    6: 'Đã phục vụ',
  };

  const statusIcons = {
    0: <Clock size={14} />,
    1: <span className="font-bold font-mono text-[10px]">KG</span>,
    2: <CheckCircle size={14} />,
    3: <XCircle size={14} />,
    4: <Flame size={14} />,
    5: <Utensils size={14} />,
    6: <CheckCircle size={14} />,
  };

  return (
    <div className="p-4 pb-24 flex flex-col h-full bg-gray-50">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h2 className="text-xl font-bold">Món đã gọi</h2>
          <p className="text-xs text-gray-500 font-mono">#{order.OrderNumber}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={callingStaff}
            onClick={() => handleCallStaffSupport('Khách gọi nhân viên hỗ trợ tại bàn')}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-full shadow-xs text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60"
          >
            <BellRing size={14} />
            <span>{callingStaff ? 'Đang gọi...' : 'Gọi nhân viên'}</span>
          </button>
          <button onClick={() => refetch()} className="p-2 bg-white rounded-full shadow-sm text-gray-500 hover:text-primary transition-colors">
            <RefreshCcw size={18} className={isRefetching ? 'animate-spin text-primary' : ''} />
          </button>
        </div>
      </div>

      {/* Hộp thoại hướng dẫn Gọi nhân viên hỗ trợ khi khách bấm hủy món đã vào chế biến / đã phục vụ */}
      {supportPromptLine && (
        <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 shadow-xs animate-in fade-in duration-150">
          <div className="flex justify-between items-start gap-2">
            <p className="text-xs font-semibold leading-relaxed">{supportPromptLine.statusMsg}</p>
            <button
              type="button"
              onClick={() => setSupportPromptLine(null)}
              className="text-amber-700 hover:text-amber-900 p-0.5"
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-2.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSupportPromptLine(null)}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-bold text-gray-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={callingStaff}
              onClick={() =>
                handleCallStaffSupport(
                  `Khách cần hỗ trợ về món "${supportPromptLine.line.MenuItemName}"`
                )
              }
              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
            >
              <BellRing size={13} />
              <span>{callingStaff ? 'Đang gọi...' : 'Gọi nhân viên hỗ trợ ngay'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3 mb-6 flex-1">
        {order.lines.map((line, idx) => (
          <div key={`${line.OrderLineID}-${idx}`} className={`bg-white p-3 rounded-xl shadow-sm border ${line.Status === 3 ? 'opacity-60 border-red-100' : 'border-gray-100'}`}>
            <div className="flex justify-between items-start mb-2">
              <div className="pr-2">
                <h3 className="font-bold text-sm text-gray-800">{line.MenuItemName}</h3>
                {Array.isArray(line.options) && line.options.length > 0 && (
                  <p className="text-[11px] font-semibold text-primary mt-0.5">
                    {line.options.map((o) => `${o.optionGroupName}: ${o.optionValueName}`).join(' · ')}
                  </p>
                )}
                {line.GuestName && (
                  <span className="inline-block text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full mt-1">
                    Người gọi: {line.GuestName}
                  </span>
                )}
              </div>
              <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${statusColors[line.Status]}`}>
                {statusIcons[line.Status]}
                {statusLabels[line.Status]}
              </div>
            </div>
            
            <div className="flex justify-between items-end">
              <div>
                {line.IsWeightBased === 1 && line.Status === 1 ? (
                  <p className="text-sm text-gray-500 italic">Chưa xác định khối lượng</p>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm bg-gray-100 px-2 rounded-md">{Number(line.Quantity)} {line.IsWeightBased ? 'kg' : 'phần'}</span>
                    <span className="text-gray-400 text-xs">x</span>
                    <span className="text-sm text-gray-600">{new Intl.NumberFormat('vi-VN').format(line.UnitPrice)}</span>
                  </div>
                )}
                {line.Note && <p className="text-xs text-gray-500 italic mt-1">"{line.Note}"</p>}
                {line.CancelReason && line.Status === 3 && (
                  <p className="text-xs text-red-500 italic mt-1">
                    Lý do hủy: {String(line.CancelReason).replace(/^\[YC_HUY\]\s*/i, '')}
                  </p>
                )}
                {line.Status !== 3 &&
                (line.Status === 0 || line.Status === 1 || line.Status === 2) &&
                (line.CancelRequested === 1 || String(line.CancelReason || '').startsWith('[YC_HUY]')) ? (
                  <span className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    ⏳ Đã gửi yêu cầu hủy món — chờ xác nhận
                  </span>
                ) : (
                  line.Status !== 3 &&
                  order.Status !== 3 && (
                    <button
                      type="button"
                      disabled={requestingCancelId === line.OrderLineID}
                      onClick={() => handleCustomerRequestCancelLine(line)}
                      className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold transition-colors disabled:opacity-50"
                    >
                      <XCircle size={12} />
                      {requestingCancelId === line.OrderLineID
                        ? 'Đang xử lý...'
                        : line.Status === 0 || line.Status === 1
                        ? 'Hủy món'
                        : 'Yêu cầu hủy món'}
                    </button>
                  )
                )}
              </div>
              
              {line.Status !== 3 && !(line.IsWeightBased === 1 && line.Status === 1) && (
                <p className="font-bold text-primary">
                  {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(line.Quantity) * Number(line.UnitPrice))}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-4">
        <div className="flex justify-between items-center mb-1">
          <span className="text-gray-600">Tổng cộng (tạm tính)</span>
          <span className="text-xl font-bold text-primary">
            {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(calculateTotal())}
          </span>
        </div>
        <p className="text-[10px] text-gray-400 text-right">Chưa bao gồm thuế và phí dịch vụ</p>
      </div>

      <div className="flex gap-3 mb-2">
        <button 
          onClick={() => navigate('/customer/menu')}
          className="flex-1 font-bold py-3.5 rounded-xl border-2 border-primary text-primary hover:bg-primary-subtle transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
        >
          <Utensils size={18} /> Gọi thêm món
        </button>
        <button 
          onClick={handleOpenPaymentModal}
          disabled={isRequesting || isRedirectingVnpay}
          className={`flex-1 font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 ${
            order.Status === 3 ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-primary text-white hover:bg-primary/90 active:scale-[0.98]'
          }`}
        >
          <CreditCard size={18} />
          {order.Status === 3 ? 'THANH TOÁN VNPAY' : 'THANH TOÁN'}
        </button>
      </div>

      {/* Modal Thanh toán & VNPay (render qua Portal để không bị thanh điều hướng dưới che trên mobile) */}
      {showPayModal && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-center border-b pb-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-800">Xác nhận thanh toán</h3>
                <p className="text-xs text-gray-500">
                  {previewData?.tableName || table?.tableName || 'Bàn'} · Phiên #{previewData?.sessionId || sessionId || ''}
                </p>
              </div>
              <button
                onClick={() => !isRedirectingVnpay && setShowPayModal(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500"
              >
                <X size={20} />
              </button>
            </div>

            {isRedirectingVnpay ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="font-bold text-gray-800">Đang chuyển đến cổng thanh toán VNPay...</p>
                <p className="text-xs text-gray-500">Vui lòng không đóng trình duyệt hoặc bấm tải lại.</p>
              </div>
            ) : isLoadingPreview ? (
              <div className="py-10 text-center text-gray-500 text-sm">Đang tính toán hóa đơn...</div>
            ) : previewData ? (
              <>
                <div className="max-h-56 overflow-y-auto space-y-2.5 mb-4 pr-1">
                  {groupInvoiceLinesByParticipant(previewData.lines || []).map((group) => (
                    <div key={group.key} className="bg-gray-50/80 rounded-xl border border-gray-200/70 p-2.5">
                      <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-dashed border-gray-200">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-800">
                          <User size={12} className="text-primary" />
                          <span>{group.participantName}</span>
                          <span className="text-[11px] font-normal text-gray-400">({group.lines.length} món)</span>
                        </span>
                        <span className="text-xs font-bold text-primary">
                          {new Intl.NumberFormat('vi-VN').format(group.subtotal)}đ
                        </span>
                      </div>
                      <div className="space-y-1">
                        {group.lines.map((l) => (
                          <div key={l.orderLineId} className="flex justify-between text-sm">
                            <span className="text-gray-700">
                              {l.menuItemName} <span className="text-gray-400">x{l.quantity}</span>
                            </span>
                            <span className="font-medium text-gray-800">
                              {new Intl.NumberFormat('vi-VN').format(l.amount)}đ
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {Array.isArray(previewData.eligiblePromotions) && previewData.eligiblePromotions.length > 0 && (
                  <div className="mb-3 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-emerald-800 uppercase tracking-wide">
                        Ưu đãi nhà hàng áp dụng cho bàn ({previewData.eligiblePromotions.length})
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                        Tự động chọn tốt nhất
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {previewData.eligiblePromotions.map((p) => {
                        const active = (selectedPromotionId ?? previewData.appliedPromotionId) === p.promotionId;
                        return (
                          <button
                            key={p.promotionId}
                            type="button"
                            onClick={() => handleSelectPromotion(p.promotionId)}
                            className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                                : 'bg-white text-gray-700 border-emerald-200 hover:border-emerald-400'
                            }`}
                          >
                            <span>{p.name}</span>
                            <span className={`ml-1.5 font-extrabold ${active ? 'text-emerald-100' : 'text-emerald-700'}`}>
                              (-{new Intl.NumberFormat('vi-VN').format(p.discountAmount)}đ)
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleSelectPromotion(0)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                          (selectedPromotionId ?? previewData.appliedPromotionId) === 0
                            ? 'bg-gray-700 text-white border-gray-700 font-bold'
                            : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        Không dùng
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-gray-50 rounded-xl p-3.5 space-y-1.5 text-sm border border-gray-100 mb-5">
                  <div className="flex justify-between text-gray-600">
                    <span>Tạm tính</span>
                    <span>{new Intl.NumberFormat('vi-VN').format(previewData.subTotal)}đ</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Thuế VAT ({previewData.vatRate}%)</span>
                    <span>{new Intl.NumberFormat('vi-VN').format(previewData.vatAmount)}đ</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Phí phục vụ ({previewData.serviceFeeRate}%)</span>
                    <span>{new Intl.NumberFormat('vi-VN').format(previewData.serviceFeeAmount)}đ</span>
                  </div>
                  {Number(previewData.discountAmount) > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Khuyến mãi {previewData.promotionName ? `(${previewData.promotionName})` : ''}</span>
                      <span>-{new Intl.NumberFormat('vi-VN').format(previewData.discountAmount)}đ</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-gray-200 font-bold text-base text-gray-900">
                    <span>Tổng cần thanh toán</span>
                    <span className="text-primary">
                      {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(previewData.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {showMomoQr && momoTx ? (
                    <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 text-center space-y-3">
                      <div className="flex items-center justify-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-600 text-white uppercase tracking-wide">
                          VietQR · SePay
                        </span>
                        <p className="text-xs font-bold uppercase text-emerald-800">
                          Quét mã QR Chuyển khoản MB Bank
                        </p>
                      </div>
                      {(momoTx.qrImageUrl || momoTx.vietQr?.qrUrl) && (
                        <img
                          src={momoTx.qrImageUrl || momoTx.vietQr?.qrUrl}
                          alt="VietQR MB Bank"
                          className="w-56 h-56 mx-auto rounded-xl border-2 border-emerald-200 bg-white p-2 shadow-xs object-contain"
                        />
                      )}
                      <div className="text-xs text-gray-700 space-y-1.5 bg-white p-3 rounded-lg border border-emerald-100 text-left">
                        <p className="flex justify-between"><span className="text-gray-500">Ngân hàng:</span> <b className="text-emerald-700">{momoTx.vietQr?.bankId || 'MB Bank'}</b></p>
                        <p className="flex justify-between"><span className="text-gray-500">Chủ tài khoản:</span> <b className="text-gray-900">{momoTx.vietQr?.accountName || 'LE QUANG HUY'}</b></p>
                        <p className="flex justify-between"><span className="text-gray-500">Số tài khoản (VA):</span> <b className="font-mono text-emerald-700">{momoTx.vietQr?.accountNo || 'VQRQANXJH4626'}</b></p>
                        <p className="flex justify-between"><span className="text-gray-500">Số tiền chuyển:</span> <b className="text-emerald-700 font-bold">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(momoTx.amount)}</b></p>
                        <p className="flex justify-between"><span className="text-gray-500">Nội dung CK (Tự động điền):</span> <b className="font-mono text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">{momoTx.transferCode || momoTx.txnRef}</b></p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white/90 border border-emerald-200 flex items-center justify-center gap-2 text-xs text-emerald-700 font-semibold">
                        <span className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin shrink-0" />
                        <span>Hệ thống đang chờ SePay xác nhận chuyển khoản tự động...</span>
                      </div>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        Mở ứng dụng <b>Ngân hàng</b> hoặc <b>MoMo</b> quét mã VietQR trên. Số tiền và nội dung <b>{momoTx.transferCode || momoTx.txnRef}</b> đã được điền sẵn. Hóa đơn sẽ tự động hoàn tất sau vài giây!
                      </p>
                      <button
                        onClick={() => setShowMomoQr(false)}
                        className="w-full py-2 text-xs text-gray-500 font-medium hover:text-gray-800"
                      >
                        ← Chọn phương thức khác
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={handleOpenMomoQr}
                        disabled={isCreatingMomo}
                        className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 text-sm shadow-sm active:scale-[0.99] transition-all disabled:opacity-70"
                      >
                        <QrCode size={18} /> {isCreatingMomo ? 'Đang tạo mã VietQR...' : 'Quét mã QR Chuyển khoản (MB Bank / SePay)'}
                      </button>

                      <button
                        onClick={handlePayWithVnpay}
                        disabled={isRedirectingVnpay}
                        className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
                      >
                        <CreditCard size={18} /> Thanh toán ngay qua VNPay
                      </button>

                      {order.Status !== 3 && (
                        <button
                          onClick={handleRequestPayment}
                          disabled={isRequesting}
                          className="w-full py-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold flex items-center justify-center gap-2 text-sm"
                        >
                          <Wallet size={16} /> Gọi thu ngân thanh toán tại quầy
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="py-6 text-center space-y-4">
                <p className="text-sm text-gray-600">
                  Hiện chưa thể tạo hóa đơn tự động (có thể còn món đang chế biến/chờ cân). Bạn vẫn có thể gọi nhân viên hỗ trợ.
                </p>
                {order.Status !== 3 && (
                  <button
                    onClick={handleRequestPayment}
                    disabled={isRequesting}
                    className="w-full py-3 rounded-xl bg-primary text-white font-bold"
                  >
                    Gọi thu ngân hỗ trợ
                  </button>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
