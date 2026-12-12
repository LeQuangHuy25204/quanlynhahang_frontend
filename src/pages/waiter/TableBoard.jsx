import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Search, ListFilter, X, Plus, Minus, User, AlertTriangle, Check, XCircle, BellRing, Clock, ArrowRightLeft, GitMerge, Split } from 'lucide-react';

export default function TableBoard() {
  const { staff } = useAuthStore();
  const isManager = staff?.roleCode === 'RestaurantAdmin';
  const [activeArea, setActiveArea] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTableForOpen, setSelectedTableForOpen] = useState(null);
  const [selectedTableForConfirm, setSelectedTableForConfirm] = useState(null);
  const [guestCount, setGuestCount] = useState(2);
  const [note, setNote] = useState('');

  const [selectedTableForOrder, setSelectedTableForOrder] = useState(null);
  const [tableActionModal, setTableActionModal] = useState(null); // null | 'transfer' | 'merge' | 'split'
  const [targetTableId, setTargetTableId] = useState('');
  const [mergeSourceSessionIds, setMergeSourceSessionIds] = useState([]);
  const [splitSelections, setSplitSelections] = useState({}); // { [orderLineId]: quantity }
  const [isProcessingTableAction, setIsProcessingTableAction] = useState(false);

  // Thêm món mới vào bàn (nhân viên)
  const [menuSearch, setMenuSearch] = useState('');
  const [cart, setCart] = useState({}); // { [menuItemId]: { item, quantity } }
  const [isSending, setIsSending] = useState(false);

  const { data: menuData } = useQuery({
    queryKey: ['staffMenu'],
    queryFn: () => apiClient.get('/menu').then(res => res.data),
  });
  const menuCategories = menuData?.categories || [];

  const { data: tables = [], isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['tables'],
    queryFn: () => apiClient.get('/tables').then(res => res.data),
    refetchInterval: 5000, // Poll every 5s for realtime updates
  });

  const { data: myAssignedAreas = [] } = useQuery({
    queryKey: ['my-assigned-areas', staff?.staffId],
    queryFn: () => apiClient.get('/attendance/my-assignment').then(res => res.data || []),
    enabled: staff?.roleCode === 'Waiter',
  });

  const hasWaitingTables = tables.some(t => t.Session?.Status === 0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), hasWaitingTables ? 1000 : 15000);
    return () => clearInterval(timer);
  }, [hasWaitingTables]);

  const formatMmSs = (totalSecs) => {
    const safe = Math.max(0, Math.floor(totalSecs));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const getWaitStats = (session) => {
    if (!session) return { elapsed: 0, remaining: 300 };
    const startMs = new Date(session.CreatedAt || session.StartTime).getTime();
    const timeoutSecs = session.WaitTimeoutSeconds || 300;
    const expiresMs = session.ExpiresAt ? new Date(session.ExpiresAt).getTime() : (startMs + timeoutSecs * 1000);
    return {
      elapsed: Math.max(0, Math.floor((nowMs - startMs) / 1000)),
      remaining: Math.max(0, Math.floor((expiresMs - nowMs) / 1000)),
    };
  };

  const { data: orderLines = [], isLoading: isLoadingOrder, refetch: refetchOrderLines } = useQuery({
    queryKey: ['orderLines', selectedTableForOrder?.Session?.SessionID],
    queryFn: () => apiClient.get(`/orders/session/${selectedTableForOrder.Session.SessionID}`).then(res => res.data),
    enabled: !!selectedTableForOrder?.Session?.SessionID,
    refetchInterval: 5000,
  });

  const areas = Array.from(new Set(tables.map(t => t.AreaName)));

  const closeOrderPanel = () => {
    setSelectedTableForOrder(null);
    setCart({});
    setMenuSearch('');
  };

  const addToCart = (item) => {
    setCart(prev => ({
      ...prev,
      [item.menuItemId]: { item, quantity: (prev[item.menuItemId]?.quantity || 0) + 1 },
    }));
  };

  const changeCartQty = (menuItemId, delta) => {
    setCart(prev => {
      const entry = prev[menuItemId];
      if (!entry) return prev;
      const quantity = entry.quantity + delta;
      const next = { ...prev };
      if (quantity <= 0) delete next[menuItemId];
      else next[menuItemId] = { ...entry, quantity };
      return next;
    });
  };

  const cartEntries = Object.values(cart);
  const cartTotal = cartEntries.reduce((s, e) => s + e.item.finalPrice * e.quantity, 0);

  const handleSendNewItems = async () => {
    if (!selectedTableForOrder || cartEntries.length === 0) return;
    setIsSending(true);
    try {
      await apiClient.post('/orders/staff-add', {
        sessionId: selectedTableForOrder.Session.SessionID,
        items: cartEntries.map(e => ({ menuItemId: e.item.menuItemId, quantity: e.quantity })),
      });
      toast.success('Đã thêm món vào bàn và gửi xuống bếp');
      setCart({});
      refetchOrderLines();
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi thêm món');
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenTable = async (e) => {
    e.preventDefault();
    if (!selectedTableForOpen) return;

    try {
      await apiClient.post(`/sessions/open`, {
        tableId: selectedTableForOpen.TableID,
        guestCount: guestCount,
        note: note
      });
      toast.success('Mở bàn thành công');
      setSelectedTableForOpen(null);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi mở bàn');
    }
  };

  const handleConfirmTable = async () => {
    if (!selectedTableForConfirm) return;
    try {
      await apiClient.put(`/sessions/${selectedTableForConfirm.Session.SessionID}/status`, { status: 1 });
      toast.success('Đã xác nhận mở bàn cho khách');
      setSelectedTableForConfirm(null);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi xác nhận mở bàn');
      if (err?.message?.includes('tự động đóng')) {
        setSelectedTableForConfirm(null);
        refetch();
      }
    }
  };

  const handleApproveCancelLine = async (line) => {
    const isCookingOrLater = [4, 5, 6].includes(Number(line.Status));
    const cleanDefault = String(line.CancelReason || 'Khách yêu cầu hủy món').replace(/^\[YC_HUY\]\s*/i, '');

    // Nếu món đã ở trạng thái Đang chế biến trở về sau và người dùng là Nhân viên / Thu ngân -> gửi yêu cầu lên Quản lý
    if (isCookingOrLater && !isManager) {
      const reason = window.prompt(
        `Món "${line.MenuItemName}" đã ở trạng thái chế biến/phục vụ. Cần sự chấp nhận của Quản lý chi nhánh hoặc Quản lý nhà hàng.\nNhập lý do hủy để trình Quản lý duyệt:`,
        cleanDefault
      );
      if (reason === null) return;
      if (!reason.trim()) {
        toast.error('Vui lòng điền lý do hủy món để gửi Quản lý.');
        return;
      }
      try {
        await apiClient.post(`/orders/lines/${line.OrderLineID}/staff-request-cancel`, {
          cancelReason: reason.trim(),
        });
        toast.success(`Đã gửi yêu cầu hủy món "${line.MenuItemName}" lên Quản lý duyệt!`);
        refetchOrderLines();
        refetch();
      } catch (err) {
        toast.error(err.message || 'Lỗi gửi yêu cầu hủy lên Quản lý');
      }
      return;
    }

    const reason = window.prompt(`Xác nhận hủy món "${line.MenuItemName}" — Vui lòng nhập lý do hủy:`, cleanDefault);
    if (reason === null) return;
    if (!reason.trim()) {
      toast.error('Vui lòng điền lý do hủy món.');
      return;
    }
    try {
      await apiClient.patch(`/orders/lines/${line.OrderLineID}/cancel`, {
        cancelReason: reason.trim(),
      });
      toast.success(`Đã hủy món "${line.MenuItemName}"`);
      refetchOrderLines();
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi hủy món');
    }
  };

  const handleRejectCancelLine = async (line) => {
    try {
      await apiClient.patch(`/orders/lines/${line.OrderLineID}/reject-cancel`);
      toast.info(`Đã từ chối yêu cầu hủy và giữ nguyên món "${line.MenuItemName}"`);
      refetchOrderLines();
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi từ chối yêu cầu hủy');
    }
  };

  const handleResolveSupport = async (sessionId, tableName, e) => {
    if (e) e.stopPropagation();
    try {
      await apiClient.delete(`/sessions/${sessionId}/call-staff`);
      toast.success(`Đã xác nhận hỗ trợ xong cho ${tableName}`);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi xác nhận hỗ trợ');
    }
  };

  const hasCookingLine = orderLines.some(l => l.Status === 4);
  const hasReadyLine = orderLines.some(l => l.Status === 5);
  const hasActiveLine = orderLines.some(l => l.Status !== 3);
  const unconfirmedCount = orderLines.filter(l => l.Status === 0 || l.Status === 1).length;
  const billableLines = orderLines.filter(l => l.Status !== 3 && l.Status !== 0 && l.Status !== 1);
  const alreadyRequested = selectedTableForOrder?.Session?.Order?.Status === 3;

  let paymentBlockReason = '';
  if (selectedTableForOrder) {
    if (selectedTableForOrder.Session?.Status !== 1) {
      paymentBlockReason = 'Chỉ yêu cầu thanh toán khi bàn đang phục vụ';
    } else if (alreadyRequested) {
      paymentBlockReason = 'Đã gửi yêu cầu thanh toán cho Thu ngân';
    } else if (isLoadingOrder) {
      paymentBlockReason = 'Đang tải danh sách món...';
    } else if (!hasActiveLine) {
      paymentBlockReason = 'Bàn chưa có món nào được gọi để yêu cầu thanh toán';
    } else if (billableLines.length === 0 && unconfirmedCount > 0) {
      paymentBlockReason = 'Bàn chỉ có món chưa xác nhận, không có món nào để thanh toán';
    } else if (hasCookingLine) {
      paymentBlockReason = 'Còn món đang chế biến, chưa thể yêu cầu thanh toán';
    } else if (hasReadyLine) {
      paymentBlockReason = 'Còn món đang chờ phục vụ (bếp đã làm xong, chưa mang ra bàn), chưa thể thanh toán';
    }
  }

  const handleRequestPayment = async () => {
    if (!selectedTableForOrder || paymentBlockReason) {
      if (paymentBlockReason) toast.info(paymentBlockReason);
      return;
    }
    if (unconfirmedCount > 0 && !window.confirm(`Có ${unconfirmedCount} món chưa xác nhận sẽ bị hủy và tạm tính sẽ được tính lại. Tiếp tục?`)) return;
    try {
      const activeOrderId = orderLines[0]?.OrderID;
      const res = await apiClient.post(`/orders/${activeOrderId}/staff-request-payment`);
      toast.success(res?.message || 'Đã gửi yêu cầu thanh toán tới quầy Thu ngân!');
      closeOrderPanel();
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi gửi yêu cầu thanh toán');
      refetchOrderLines();
    }
  };

  // Đóng bàn:
  // Nếu bàn ĐÃ CÓ MÓN (hasActiveLine = true), chặn đóng bàn (phải yêu cầu tính tiền và để thu ngân thanh toán).
  // Nếu bàn CHƯA CÓ MÓN hay gì cả (hasActiveLine = false), nhân viên / thu ngân / quản lý ĐƯỢC PHÉP đóng bàn ngay!
  let closeBlockReason = '';
  if (isLoadingOrder) {
    closeBlockReason = 'Đang tải dữ liệu món...';
  } else if (hasActiveLine) {
    closeBlockReason = 'Bàn đã có món, chỉ được đóng bàn sau khi Thu ngân xác nhận thanh toán.';
  }

  const handleForceCloseTable = async () => {
    if (!selectedTableForOrder) return;
    if (closeBlockReason) { toast.info(closeBlockReason); return; }
    if (!window.confirm(`Đóng bàn ${selectedTableForOrder.Name}? Bàn chưa có món nào nên sẽ kết thúc phiên và trở về trạng thái Trống.`)) return;
    try {
      await apiClient.put(`/sessions/${selectedTableForOrder.Session.SessionID}/status`, { status: 2 });
      toast.success(`Đã đóng bàn ${selectedTableForOrder.Name}`);
      closeOrderPanel();
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi đóng bàn');
    }
  };

  const handleRejectTable = async () => {
    if (!selectedTableForConfirm) return;
    if (!window.confirm(`Hủy phiên mở bàn cho ${selectedTableForConfirm.Name}?`)) return;
    try {
      await apiClient.put(`/sessions/${selectedTableForConfirm.Session.SessionID}/status`, { status: 2 });
      toast.success(`Đã hủy phiên bàn ${selectedTableForConfirm.Name}`);
      setSelectedTableForConfirm(null);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi hủy phiên bàn');
    }
  };

  const handleQuickCloseEmptyTable = async (table) => {
    if (!table?.Session) return;
    if (!window.confirm(`Đóng bàn ${table.Name}? Bàn chưa có món nào nên sẽ kết thúc phiên và trở về trạng thái Trống.`)) return;
    try {
      await apiClient.put(`/sessions/${table.Session.SessionID}/status`, { status: 2 });
      toast.success(`Đã đóng bàn ${table.Name}`);
      refetch();
    } catch (err) {
      toast.error(err.message || 'Lỗi khi đóng bàn');
    }
  };

  const handleTableClick = (table, session) => {
    if (!session) {
      // Empty table -> Open manually
      setSelectedTableForOpen(table);
      setGuestCount(2);
      setNote('');
    } else if (session.Status === 0) {
      // Waiting for confirmation -> Confirm
      setSelectedTableForConfirm(table);
    } else {
      // Table is active -> open order details
      setSelectedTableForOrder(table);
    }
  };

  if (isLoading && !isRefetching) return <div className="p-10 text-center text-gray-500">Đang tải danh sách bàn...</div>;

  const filteredTables = tables.filter(t => {
    const matchArea = activeArea === 'all' || t.AreaName === activeArea;
    const matchSearch = t.Name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchArea && matchSearch;
  });

  // Calculate stats
  const totalTables = tables.length;
  const waitingConfirmTables = tables.filter(t => t.Session?.Status === 0);
  const cancelRequestTables = tables.filter(t => (t.Session?.CancelRequestCount || 0) > 0);
  const needSupportTables = tables.filter(t => Boolean(t.Session?.NeedSupport));
  const servingTables = tables.filter(t => t.Session?.Status === 1 && t.Session?.Order?.Status !== 3).length;
  const waitingPayTables = tables.filter(t => t.Session?.Status === 1 && t.Session?.Order?.Status === 3).length;

  return (
    <div className="h-full flex flex-col p-2 md:p-6 bg-bg-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end mb-6 gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold text-text-primary leading-tight">Sơ đồ bàn</h1>
          <p className="text-[14px] text-text-secondary mt-1">
            {totalTables} bàn · {servingTables} đang phục vụ · {waitingPayTables} chờ thanh toán
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" size={18} />
            <input
              type="text"
              placeholder="Tìm bàn..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-2 w-full md:w-[240px] bg-white border border-border rounded-full text-[14px] focus:outline-none focus:border-primary transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Notification Banner: Khu vực phụ trách trong ca */}
      {staff?.roleCode === 'Waiter' && myAssignedAreas.length > 0 && (
        <div className="mb-4 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-[13px] font-bold text-emerald-800">
            📍 Khu vực phụ trách trong ca hôm nay: <span className="underline">{myAssignedAreas.map(a => a.AreaName).join(', ')}</span> — Chỉ hiển thị các bàn bạn phụ trách.
          </p>
        </div>
      )}

      {/* Notification Banner: Bàn chờ xác nhận */}
      {waitingConfirmTables.length > 0 && (
        <div className="mb-6 bg-info/10 border border-info/30 rounded-2xl p-4 flex items-center gap-4 animate-pulse">
          <div className="w-10 h-10 bg-info text-white rounded-xl flex items-center justify-center shrink-0">
            <User size={20} />
          </div>
          <div className="flex-1">
            <p className="font-bold text-info text-[15px]">{waitingConfirmTables.length} bàn đang chờ xác nhận mở!</p>
            <p className="text-[13px] text-info/70 mt-0.5">
              {waitingConfirmTables.map(t => `${t.Name} (tự đóng sau ${formatMmSs(getWaitStats(t.Session).remaining)})`).join(', ')} — khách đang chờ
            </p>
          </div>
          <button
            onClick={() => setSelectedTableForConfirm(waitingConfirmTables[0])}
            className="px-4 py-2 bg-info text-white font-bold rounded-xl text-[13px] shrink-0 hover:bg-info/90 active:scale-95 transition-all shadow-sm"
          >
            Xác nhận ngay
          </button>
        </div>
      )}

      {/* Notification Banner: Khách gọi nhân viên cần hỗ trợ tại bàn */}
      {needSupportTables.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-center gap-4 animate-pulse">
          <div className="w-10 h-10 bg-amber-500 text-white rounded-xl flex items-center justify-center shrink-0">
            <BellRing size={20} />
          </div>
          <div className="flex-1">
            <p className="font-bold text-amber-800 text-[15px]">
              Khách hàng đang gọi nhân viên cần hỗ trợ tại {needSupportTables.length} bàn!
            </p>
            <p className="text-[13px] text-amber-700 mt-0.5">
              {needSupportTables
                .map(t => `${t.Name}${t.Session?.SupportNote ? ` (${t.Session.SupportNote})` : ''}`)
                .join(' · ')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSelectedTableForOrder(needSupportTables[0])}
              className="px-3.5 py-2 bg-white border border-amber-300 text-amber-800 font-bold rounded-xl text-[13px] hover:bg-amber-100 transition-all"
            >
              Xem bàn
            </button>
            <button
              onClick={(e) =>
                handleResolveSupport(
                  needSupportTables[0].Session.SessionID,
                  needSupportTables[0].Name,
                  e
                )
              }
              className="px-4 py-2 bg-amber-600 text-white font-bold rounded-xl text-[13px] hover:bg-amber-700 active:scale-95 transition-all shadow-sm"
            >
              ✓ Đã hỗ trợ
            </button>
          </div>
        </div>
      )}

      {/* Notification Banner: Khách yêu cầu hủy món tại bàn */}
      {cancelRequestTables.length > 0 && (
        <div className="mb-6 bg-red-50 border border-red-300 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-10 h-10 bg-red-600 text-white rounded-xl flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div className="flex-1">
            <p className="font-bold text-red-700 text-[15px]">
              Có yêu cầu hủy món từ khách tại {cancelRequestTables.length} bàn!
            </p>
            <p className="text-[13px] text-red-600 mt-0.5">
              {cancelRequestTables.map(t => `${t.Name} (${t.Session.CancelRequestCount} món)`).join(', ')} — bấm xem bàn để duyệt hoặc giữ món
            </p>
          </div>
          <button
            onClick={() => setSelectedTableForOrder(cancelRequestTables[0])}
            className="px-4 py-2 bg-red-600 text-white font-bold rounded-xl text-[13px] shrink-0 hover:bg-red-700 active:scale-95 transition-all shadow-sm"
          >
            Xem & xử lý ngay
          </button>
        </div>
      )}

      {/* Legends & Filters */}
      <div className="flex flex-wrap items-center gap-6 mb-6">
        <div className="flex items-center gap-4 text-[12px] font-semibold text-text-primary">
          <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-border"></div>Trống</div>
          <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-info"></div>Chờ xác nhận</div>
          <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-danger"></div>Đang phục vụ</div>
          <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-warning"></div>Chờ thanh toán</div>
        </div>
      </div>

      {/* Area Tabs */}
      <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-4 mt-2">
        KHU VỰC {activeArea === 'all' ? 'TẤT CẢ' : activeArea}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {filteredTables.map(table => {
          const session = table.Session;

          let cardBorder = 'border-border/60';
          let dotColor = 'bg-border';
          let badgeClass = 'text-text-tertiary border-border';
          let statusText = 'Trống';
          let content = <p className="text-[13px] text-text-tertiary mt-6">Nhấn để mở bàn</p>;
          let badgeTextColor = 'text-text-tertiary';

          if (session) {
            // Chờ xác nhận (khách quét QR)
            if (session.Status === 0) {
              const { elapsed, remaining } = getWaitStats(session);
              const isExpiringSoon = remaining <= 60;
              cardBorder = isExpiringSoon ? 'border-amber-500' : 'border-[#3b82f6]'; // Blue -> Amber warning
              dotColor = isExpiringSoon ? 'bg-amber-500 animate-ping' : 'bg-[#3b82f6] animate-pulse';
              badgeClass = isExpiringSoon ? 'border-amber-500' : 'border-[#3b82f6]';
              badgeTextColor = isExpiringSoon ? 'text-amber-700' : 'text-[#3b82f6]';
              statusText = 'Chờ mở bàn';
              content = (
                <div className="mt-4 text-[13px] text-text-secondary w-full">
                  <p className="flex items-center gap-1">
                    <Clock size={12} className="shrink-0" />
                    <span>Đã chờ {formatMmSs(elapsed)}</span>
                  </p>
                  <div className="flex justify-between items-end mt-3">
                    <span className="text-[11px] text-text-tertiary">Tự đóng sau</span>
                    <span className={`font-mono font-bold text-[14px] ${isExpiringSoon ? 'text-danger' : 'text-info'}`}>
                      {formatMmSs(remaining)}
                    </span>
                  </div>
                </div>
              );
            }
            // Đã mở bàn (đang phục vụ)
            else if (session.Status === 1) {
              const startTime = new Date(session.StartTime);
              const durationMinutes = Math.floor((new Date() - startTime) / 60000);
              const guestCount = session.GuestCount || 0;
              const subtotal = session.TotalAmount || 0; // Fixed from Order?.TotalAmount to TotalAmount

              // Chờ thanh toán
              if (session.Order?.Status === 3) {
                cardBorder = 'border-[#f59e0b]'; // Orange
                dotColor = 'bg-[#f59e0b]';
                badgeClass = 'border-[#f59e0b]';
                badgeTextColor = 'text-[#f59e0b]';
                statusText = 'Chờ thanh toán';
              } else {
                cardBorder = 'border-[#ef4444]'; // Red
                dotColor = 'bg-[#ef4444]';
                badgeClass = 'border-[#ef4444]';
                badgeTextColor = 'text-[#ef4444]';
                statusText = 'Đang phục vụ';
              }

              content = (
                <div className="mt-4 text-[13px] text-text-secondary w-full">
                  <p>{guestCount} khách • {durationMinutes} phút</p>
                  <div className="flex justify-between items-end mt-4">
                    <span className="text-text-tertiary">Tạm tính</span>
                    <span className="font-bold text-[16px] text-text-primary">
                      {new Intl.NumberFormat('vi-VN').format(subtotal)}đ
                    </span>
                  </div>
                  {subtotal === 0 && session.Order?.Status !== 3 && (
                    <div className="mt-2.5 pt-2 border-t border-border/50 flex justify-end">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickCloseEmptyTable(table);
                        }}
                        className="text-[11px] font-bold text-danger hover:bg-danger/10 px-2 py-0.5 rounded transition-colors"
                        title="Bàn chưa có món, bấm để đóng bàn ngay"
                      >
                        ✕ Đóng bàn trống
                      </button>
                    </div>
                  )}
                </div>
              );
            }
          }

          return (
            <div
              key={table.TableID}
              onClick={() => handleTableClick(table, session)}
              className={`bg-white rounded-[16px] border-[1.5px] ${cardBorder} p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer relative min-h-[150px] flex flex-col items-start`}
            >
              <div className="flex justify-between items-start w-full mb-1">
                <span className="font-bold text-[20px] text-text-primary leading-none">{table.Name}</span>
                <div className="flex items-center gap-1.5">
                  {/* Fake bell icon for Figma similarity if serving */}
                  {statusText === 'Đang phục vụ' && (
                    <div className="relative">
                      <svg className="w-4 h-4 text-[#ef4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg>
                      <div className="absolute top-0 right-0 w-1.5 h-1.5 bg-[#ef4444] rounded-full border border-white"></div>
                    </div>
                  )}
                  <div className={`w-2.5 h-2.5 rounded-full ${dotColor}`}></div>
                </div>
              </div>

              <div className={`inline-flex px-3 py-0.5 rounded-full border-[1.5px] text-[11px] font-bold mt-2 ${badgeClass} ${badgeTextColor}`}>
                {statusText}
              </div>

              {session?.NeedSupport && (
                <div className="w-full mt-2 p-2 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-extrabold text-amber-800 min-w-0">
                    <BellRing size={12} className="shrink-0 text-amber-600 animate-bounce" />
                    <span className="truncate" title={session.SupportNote || 'Cần hỗ trợ'}>
                      {session.SupportNote || 'Cần hỗ trợ!'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleResolveSupport(session.SessionID, table.Name, e)}
                    className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shrink-0"
                    title="Xác nhận đã hỗ trợ khách tại bàn"
                  >
                    Đã hỗ trợ
                  </button>
                </div>
              )}

              {session?.CancelRequestCount > 0 && (
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300 text-[11px] font-extrabold mt-1.5 animate-pulse">
                  <AlertTriangle size={12} /> {session.CancelRequestCount} yêu cầu hủy món
                </div>
              )}

              <div className="mt-auto w-full">
                {content}
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: Mở Bàn */}
      {selectedTableForOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[20px] shadow-2xl w-full max-w-[400px] overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6">
              <h2 className="text-[20px] font-extrabold text-text-primary">Mở bàn {selectedTableForOpen.Name}</h2>
              <p className="text-[14px] text-text-secondary mt-1">
                Khu vực {selectedTableForOpen.AreaName} - Sức chứa 4 khách
              </p>

              <form onSubmit={handleOpenTable} className="mt-8 space-y-6">
                <div>
                  <label className="block text-[13px] font-bold text-text-primary mb-3">Số lượng khách</label>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setGuestCount(Math.max(1, guestCount - 1))}
                      className="w-10 h-10 rounded-full bg-bg-page border border-border flex items-center justify-center text-text-secondary hover:bg-gray-100"
                    >
                      <Minus size={16} />
                    </button>
                    <span className="text-[20px] font-bold text-text-primary w-8 text-center">{guestCount}</span>
                    <button
                      type="button"
                      onClick={() => setGuestCount(guestCount + 1)}
                      className="w-10 h-10 rounded-full bg-primary-subtle text-primary flex items-center justify-center hover:bg-primary/20"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-text-primary mb-2">Ghi chú (tùy chọn)</label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full p-4 bg-bg-page border border-border rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none text-[14px]"
                    placeholder="VD: Khách quen, cần ghế trẻ em..."
                    rows="3"
                  ></textarea>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[12px] text-text-tertiary">
                    Bàn sẽ chuyển sang trạng thái
                    <span className="px-2 py-0.5 rounded-full bg-danger/10 text-danger font-bold text-[10px]">Đang phục vụ</span>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTableForOpen(null)}
                    className="flex-1 py-3.5 bg-white border border-border text-text-secondary font-bold rounded-xl hover:bg-gray-50 transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3.5 bg-primary text-white font-bold rounded-xl hover:bg-primary-hover transition-colors shadow-sm"
                  >
                    Xác nhận mở bàn
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Xác nhận mở bàn (từ QR) */}
      {selectedTableForConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[20px] shadow-2xl w-full max-w-[400px] overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6">
              <div className="w-12 h-12 bg-info/10 text-info rounded-full flex items-center justify-center mb-4">
                <User size={24} />
              </div>
              <h2 className="text-[20px] font-extrabold text-text-primary">Xác nhận mở {selectedTableForConfirm.Name}</h2>
              <p className="text-[14px] text-text-secondary mt-2 leading-relaxed">
                Khách hàng vừa quét mã QR và đang chờ bạn xác nhận mở bàn để có thể bắt đầu gọi món.
              </p>
              <div className="mt-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 flex items-center justify-between">
                <span className="flex items-center gap-1.5"><Clock size={14} /> Thời gian tự đóng nếu chưa mở:</span>
                <span className="font-mono text-sm text-danger">{formatMmSs(getWaitStats(selectedTableForConfirm.Session).remaining)}</span>
              </div>

              <div className="flex gap-2 pt-6 mt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setSelectedTableForConfirm(null)}
                  className="px-3.5 py-3.5 bg-white border border-border text-text-secondary font-bold rounded-xl hover:bg-gray-50 transition-colors text-[13px]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleRejectTable}
                  className="px-3.5 py-3.5 bg-white border border-danger text-danger font-bold rounded-xl hover:bg-danger/10 transition-colors text-[13px]"
                >
                  Hủy phiên
                </button>
                <button
                  type="button"
                  onClick={handleConfirmTable}
                  className="flex-1 py-3.5 bg-info hover:bg-info/90 text-white font-bold rounded-xl transition-colors shadow-sm text-[13px]"
                >
                  Xác nhận ngay
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PANEL: Order Chi tiết */}
      {selectedTableForOrder && (
        <div className="fixed inset-0 z-40 bg-black/20" onClick={closeOrderPanel}>
          <div
            className="absolute right-0 top-0 h-full w-[800px] max-w-full bg-bg-page shadow-2xl flex flex-col animate-in slide-in-from-right duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Panel */}
            <div className="bg-white border-b border-border p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  onClick={closeOrderPanel}
                  className="p-2 hover:bg-bg-page rounded-full text-text-secondary transition-colors"
                >
                  <X size={20} />
                </button>
                <div>
                  <h2 className="text-[20px] font-extrabold text-text-primary">
                    {selectedTableForOrder.Name.startsWith('Bàn') ? selectedTableForOrder.Name : `Bàn ${selectedTableForOrder.Name}`} — Đơn món
                  </h2>
                  <p className="text-[13px] text-text-secondary mt-0.5">
                    {selectedTableForOrder.Session?.GuestCount} khách · Phiên #{selectedTableForOrder.Session?.SessionID} · Phục vụ: {staff?.fullName}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setTargetTableId(''); setTableActionModal('transfer'); }}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-page hover:bg-gray-100 text-xs font-bold flex items-center gap-1.5 text-text-primary"
                >
                  <ArrowRightLeft size={14} className="text-primary" /> Chuyển bàn
                </button>
                <button
                  type="button"
                  onClick={() => { setMergeSourceSessionIds([]); setTableActionModal('merge'); }}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-page hover:bg-gray-100 text-xs font-bold flex items-center gap-1.5 text-text-primary"
                >
                  <GitMerge size={14} className="text-info" /> Gộp bàn
                </button>
                <button
                  type="button"
                  onClick={() => { setTargetTableId(''); setSplitSelections({}); setTableActionModal('split'); }}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-page hover:bg-gray-100 text-xs font-bold flex items-center gap-1.5 text-text-primary"
                >
                  <Split size={14} className="text-warning" /> Tách bàn
                </button>
              </div>
              <div className="flex gap-2">
                <button className="px-4 py-2 bg-white border border-border text-[13px] font-bold text-text-secondary rounded-lg hover:bg-gray-50">
                  In phiếu chế biến
                </button>
                <button className="px-4 py-2 bg-white border border-border text-[13px] font-bold text-text-secondary rounded-lg hover:bg-gray-50">
                  Chuyển / Gộp bàn
                </button>
                <button
                  type="button"
                  onClick={handleForceCloseTable}
                  disabled={!!closeBlockReason}
                  title={closeBlockReason || 'Bàn chưa có món, có thể đóng bàn ngay'}
                  className={`px-4 py-2 text-[13px] font-bold rounded-lg transition-all shadow-sm ${
                    !hasActiveLine
                      ? 'bg-danger text-white hover:bg-danger/90 active:scale-95'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed opacity-50'
                  }`}
                >
                  Đóng bàn
                </button>
              </div>
            </div>

            {/* Content Panel */}
            <div className="flex-1 flex overflow-hidden">
              {/* Cột trái: Lịch sử gọi món */}
              <div className="flex-1 border-r border-border overflow-y-auto p-6 bg-white">
                <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-4">
                  DANH SÁCH MÓN ĐÃ GỌI
                </div>

                {isLoadingOrder ? (
                  <p className="text-text-secondary text-[13px]">Đang tải dữ liệu...</p>
                ) : orderLines.length === 0 ? (
                  <div className="text-center py-10">
                    <p className="text-text-tertiary text-[14px]">Bàn chưa có món nào được gọi.</p>
                  </div>
                ) : (
                  orderLines.map((line) => {
                    const isCancelReq = line.Status !== 3 && (line.CancelRequested === 1 || String(line.CancelReason || '').startsWith('[YC_HUY]'));
                    const cleanCancelReason = String(line.CancelReason || '').replace(/^\[YC_HUY\]\s*/i, '');
                    return (
                    <div key={line.OrderLineID} className={`py-4 border-b border-border ${isCancelReq ? 'bg-red-50/70 -mx-3 px-3 rounded-xl border border-red-200 my-1.5' : ''}`}>
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-bold text-[15px] text-text-primary">{line.MenuItemName}</h4>
                          {line.GuestName && <p className="text-[11px] font-semibold text-primary mt-0.5">Khách: {line.GuestName}</p>}
                          {line.Note && <p className="text-[13px] text-text-secondary mt-1">Ghi chú: "{line.Note}"</p>}
                          {line.Status === 3 && cleanCancelReason && (
                            <p className="text-[12px] text-red-600 italic mt-1">Lý do hủy: {cleanCancelReason}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-4">
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${line.Status === 0 ? 'bg-yellow-100 text-yellow-700' : // CHỜ XÁC NHẬN
                              line.Status === 1 ? 'bg-purple-100 text-purple-700' : // CHỜ CÂN
                                line.Status === 2 ? 'bg-blue-100 text-blue-700' :     // ĐÃ XÁC NHẬN
                                  line.Status === 4 ? 'bg-orange-100 text-orange-700' : // ĐANG CHẾ BIẾN
                                    line.Status === 5 ? 'bg-teal-100 text-teal-700' :     // CHỜ PHỤC VỤ
                                      line.Status === 6 ? 'bg-green-100 text-green-700' :   // ĐÃ PHỤC VỤ
                                        'bg-gray-100 text-gray-500' // ĐÃ HỦY (3)
                            }`}>
                            ● {
                              line.Status === 0 ? 'Chờ xác nhận' :
                                line.Status === 1 ? 'Chờ cân' :
                                  line.Status === 2 ? 'Đã xác nhận' :
                                    line.Status === 3 ? 'Đã hủy' :
                                      line.Status === 4 ? 'Đang chế biến' :
                                        line.Status === 5 ? 'Chờ phục vụ' :
                                          line.Status === 6 ? 'Đã phục vụ' : 'Không rõ'
                            }
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="font-bold w-[28px] text-center">{parseFloat(line.Quantity)}</span>
                          </div>
                          <span className="font-bold w-[75px] text-right">
                            {new Intl.NumberFormat('vi-VN').format(parseFloat(line.LineTotal))}đ
                          </span>
                          {line.Status !== 3 && !isCancelReq && (
                            <button
                              type="button"
                              onClick={() => handleApproveCancelLine(line)}
                              className="px-2 py-1 text-[11px] font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                              title={
                                [4, 5, 6].includes(Number(line.Status)) && !isManager
                                  ? 'Món đang chế biến trở về sau — cần gửi yêu cầu cho Quản lý duyệt'
                                  : 'Hủy món này'
                              }
                            >
                              {[4, 5, 6].includes(Number(line.Status)) && !isManager ? 'Xin QL hủy' : 'Hủy'}
                            </button>
                          )}
                        </div>
                      </div>

                      {isCancelReq && (
                        <div className="mt-2.5 pt-2.5 border-t border-red-200/80 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-red-700">
                            <span className="font-extrabold flex items-center gap-1">
                              <AlertTriangle size={13} />
                              {[4, 5, 6].includes(Number(line.Status))
                                ? 'Yêu cầu hủy món (Cần Quản lý chi nhánh / Quản lý nhà hàng duyệt)!'
                                : 'Khách gửi yêu cầu hủy món!'}
                            </span>
                            <span className="italic">Lý do: "{cleanCancelReason || 'Yêu cầu hủy món'}"</span>
                          </div>
                          {![4, 5, 6].includes(Number(line.Status)) || isManager ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApproveCancelLine(line)}
                                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 shadow-xs transition-colors"
                              >
                                <Check size={13} /> Xác nhận hủy món
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectCancelLine(line)}
                                className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors"
                              >
                                <XCircle size={13} /> Từ chối (Giữ món)
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200">
                              ⏳ Chờ Quản lý chi nhánh / Quản lý nhà hàng duyệt
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    );
                  })
                )}
              </div>

              {/* Cột phải: Thêm món mới */}
              <div className="w-[320px] bg-white flex flex-col">
                <div className="p-4 border-b border-border">
                  <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-3">
                    + THÊM MÓN VÀO BÀN
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" size={16} />
                    <input
                      type="text"
                      placeholder="Tìm món..."
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      className="w-full pl-9 p-2.5 bg-bg-page border border-border rounded-lg text-[13px] focus:outline-none focus:border-primary transition-colors"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {menuCategories.map(cat => {
                    const items = cat.items.filter(i => i.name.toLowerCase().includes(menuSearch.toLowerCase()));
                    if (items.length === 0) return null;
                    return (
                      <div key={cat.categoryId}>
                        <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-2">{cat.categoryName}</div>
                        <div className="space-y-2">
                          {items.map(item => (
                            <button
                              key={item.menuItemId}
                              type="button"
                              onClick={() => addToCart(item)}
                              className="w-full flex items-center justify-between gap-2 p-2.5 border border-border rounded-lg text-left hover:border-primary hover:bg-primary-subtle transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-[13px] font-bold text-text-primary truncate">{item.name}</p>
                                <p className="text-[12px] text-text-secondary">
                                  {new Intl.NumberFormat('vi-VN').format(item.finalPrice)}đ{item.isWeightBased ? ' / kg' : ''}
                                </p>
                              </div>
                              <Plus size={16} className="text-primary shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {cartEntries.length > 0 && (
                  <div className="border-t border-border p-3 max-h-[170px] overflow-y-auto space-y-2 bg-white">
                    <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Món chờ gửi bếp</div>
                    {cartEntries.map(({ item, quantity }) => (
                      <div key={item.menuItemId} className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="truncate flex-1 font-semibold">{item.name}</span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => changeCartQty(item.menuItemId, -1)} className="w-6 h-6 rounded-full border border-border flex items-center justify-center hover:bg-gray-100"><Minus size={12} /></button>
                          <span className="w-5 text-center font-bold">{quantity}</span>
                          <button type="button" onClick={() => changeCartQty(item.menuItemId, 1)} className="w-6 h-6 rounded-full bg-primary-subtle text-primary flex items-center justify-center hover:bg-primary/20"><Plus size={12} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-6 border-t border-border bg-bg-page/50">
                  <div className="flex justify-between mb-2">
                    <span className="text-[14px] text-text-secondary font-medium">Tạm tính</span>
                    <span className="font-bold text-[18px] text-text-primary">
                      {new Intl.NumberFormat('vi-VN').format(selectedTableForOrder?.Session?.TotalAmount || 0)}đ
                    </span>
                  </div>
                  {cartEntries.length > 0 && (
                    <div className="flex justify-between mb-4 text-[13px] text-text-secondary">
                      <span>Món mới thêm</span>
                      <span className="font-bold">+{new Intl.NumberFormat('vi-VN').format(cartTotal)}đ</span>
                    </div>
                  )}
                  <button
                    onClick={handleSendNewItems}
                    disabled={cartEntries.length === 0 || isSending}
                    className="w-full py-3.5 bg-primary text-white font-bold rounded-xl hover:bg-primary-hover transition-colors mb-3 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSending ? 'Đang gửi...' : `Gửi món mới xuống bếp${cartEntries.length ? ` (${cartEntries.reduce((s, e) => s + e.quantity, 0)})` : ''}`}
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestPayment}
                    disabled={!!paymentBlockReason}
                    title={paymentBlockReason || (unconfirmedCount > 0 ? `${unconfirmedCount} món chưa xác nhận sẽ bị hủy` : 'Gửi yêu cầu thanh toán tới Thu ngân')}
                    className={`w-full py-3.5 font-bold rounded-xl transition-all shadow-sm ${
                      alreadyRequested
                        ? 'bg-warning/15 border-2 border-warning text-warning cursor-not-allowed'
                        : 'bg-white border-2 border-primary text-primary hover:bg-primary-subtle active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white'
                    }`}
                  >
                    {alreadyRequested ? 'ĐÃ GỬI YÊU CẦU THANH TOÁN' : 'YÊU CẦU THANH TOÁN'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Chuyển / Gộp / Tách bàn */}
      {tableActionModal && selectedTableForOrder?.Session && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4" onClick={() => setTableActionModal(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <h3 className="text-lg font-extrabold text-gray-900">
                {tableActionModal === 'transfer' && `Chuyển bàn ${selectedTableForOrder.Name}`}
                {tableActionModal === 'merge' && `Gộp bàn vào ${selectedTableForOrder.Name}`}
                {tableActionModal === 'split' && `Tách món từ ${selectedTableForOrder.Name}`}
              </h3>
              <button onClick={() => setTableActionModal(null)} className="p-1 rounded-full hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>

            {tableActionModal === 'transfer' && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500">Chọn bàn trống để chuyển toàn bộ phiên và món đã gọi sang:</p>
                <select
                  value={targetTableId}
                  onChange={(e) => setTargetTableId(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-xl text-sm bg-white"
                >
                  <option value="">-- Chọn bàn đích còn trống --</option>
                  {tables.filter((t) => !t.Session && t.TableID !== selectedTableForOrder.TableID).map((t) => (
                    <option key={t.TableID} value={t.TableID}>{t.Name} ({t.AreaName})</option>
                  ))}
                </select>
                <button
                  disabled={!targetTableId || isProcessingTableAction}
                  onClick={async () => {
                    setIsProcessingTableAction(true);
                    try {
                      await apiClient.post(`/sessions/${selectedTableForOrder.Session.SessionID}/transfer`, {
                        targetTableId: Number(targetTableId),
                      });
                      toast.success('Đã chuyển bàn thành công!');
                      setTableActionModal(null);
                      closeOrderPanel();
                      refetch();
                    } catch (err) {
                      toast.error(err.message || 'Lỗi chuyển bàn');
                    } finally {
                      setIsProcessingTableAction(false);
                    }
                  }}
                  className="w-full py-3 bg-primary text-white font-bold rounded-xl text-sm disabled:opacity-50"
                >
                  {isProcessingTableAction ? 'Đang chuyển...' : 'Xác nhận chuyển bàn'}
                </button>
              </div>
            )}

            {tableActionModal === 'merge' && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500">Chọn các bàn đang phục vụ muốn gộp vào <strong>{selectedTableForOrder.Name}</strong>:</p>
                <div className="max-h-52 overflow-y-auto space-y-2">
                  {tables
                    .filter((t) => t.Session?.Status === 1 && t.Session.SessionID !== selectedTableForOrder.Session.SessionID)
                    .map((t) => {
                      const sid = t.Session.SessionID;
                      const checked = mergeSourceSessionIds.includes(sid);
                      return (
                        <label key={t.TableID} className="flex items-center justify-between p-3 border rounded-xl cursor-pointer hover:bg-gray-50">
                          <span className="text-sm font-bold">{t.Name} ({t.AreaName}) — Phiên #{sid}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setMergeSourceSessionIds((prev) =>
                                checked ? prev.filter((id) => id !== sid) : [...prev, sid]
                              )
                            }
                          />
                        </label>
                      );
                    })}
                </div>
                <button
                  disabled={mergeSourceSessionIds.length === 0 || isProcessingTableAction}
                  onClick={async () => {
                    setIsProcessingTableAction(true);
                    try {
                      await apiClient.post('/sessions/merge', {
                        sourceSessionIds: mergeSourceSessionIds,
                        targetSessionId: selectedTableForOrder.Session.SessionID,
                      });
                      toast.success('Đã gộp bàn thành công!');
                      setTableActionModal(null);
                      refetchOrderLines();
                      refetch();
                    } catch (err) {
                      toast.error(err.message || 'Lỗi gộp bàn');
                    } finally {
                      setIsProcessingTableAction(false);
                    }
                  }}
                  className="w-full py-3 bg-info text-white font-bold rounded-xl text-sm disabled:opacity-50"
                >
                  {isProcessingTableAction ? 'Đang gộp...' : 'Xác nhận gộp bàn'}
                </button>
              </div>
            )}

            {tableActionModal === 'split' && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500">Chọn bàn trống đích và số lượng món cần tách sang:</p>
                <select
                  value={targetTableId}
                  onChange={(e) => setTargetTableId(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-xl text-sm bg-white"
                >
                  <option value="">-- Chọn bàn đích còn trống --</option>
                  {tables.filter((t) => !t.Session && t.TableID !== selectedTableForOrder.TableID).map((t) => (
                    <option key={t.TableID} value={t.TableID}>{t.Name} ({t.AreaName})</option>
                  ))}
                </select>
                <div className="max-h-52 overflow-y-auto space-y-2">
                  {orderLines.filter((l) => l.Status !== 3).map((l) => (
                    <div key={l.OrderLineID} className="flex items-center justify-between p-2.5 border rounded-xl text-xs">
                      <div>
                        <p className="font-bold text-gray-900">{l.MenuItemName}</p>
                        <p className="text-gray-400">Hiện có: {Number(l.Quantity)}</p>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={Number(l.Quantity)}
                        step="1"
                        placeholder="0"
                        value={splitSelections[l.OrderLineID] || ''}
                        onChange={(e) => setSplitSelections((prev) => ({ ...prev, [l.OrderLineID]: e.target.value }))}
                        className="w-20 p-1.5 border rounded-lg text-center font-bold"
                      />
                    </div>
                  ))}
                </div>
                <button
                  disabled={!targetTableId || isProcessingTableAction}
                  onClick={async () => {
                    const items = Object.entries(splitSelections)
                      .map(([orderLineId, quantity]) => ({ orderLineId: Number(orderLineId), quantity: Number(quantity) }))
                      .filter((x) => x.quantity > 0);
                    if (items.length === 0) {
                      toast.error('Vui lòng nhập số lượng ít nhất 1 món cần tách.');
                      return;
                    }
                    setIsProcessingTableAction(true);
                    try {
                      await apiClient.post(`/sessions/${selectedTableForOrder.Session.SessionID}/split`, {
                        targetTableId: Number(targetTableId),
                        items,
                      });
                      toast.success('Đã tách bàn thành công!');
                      setTableActionModal(null);
                      refetchOrderLines();
                      refetch();
                    } catch (err) {
                      toast.error(err.message || 'Lỗi tách bàn');
                    } finally {
                      setIsProcessingTableAction(false);
                    }
                  }}
                  className="w-full py-3 bg-warning text-white font-bold rounded-xl text-sm disabled:opacity-50"
                >
                  {isProcessingTableAction ? 'Đang tách...' : 'Xác nhận tách bàn'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
