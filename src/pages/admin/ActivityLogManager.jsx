import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { format } from 'date-fns';
import {
  History,
  Search,
  RefreshCcw,
  ShieldAlert,
  AlertTriangle,
  Info,
  Users,
  Bot,
  Clock,
  Eye,
  X,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Store,
  GitBranch,
  Globe,
  Filter,
} from 'lucide-react';

const ACTOR_BADGE_MAP = {
  RestaurantAdmin: { label: 'Quản lý nhà hàng', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  Kitchen: { label: 'Nhân viên bếp', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  Cashier: { label: 'Thu ngân', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  Waiter: { label: 'Phục vụ', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Guest: { label: 'Khách hàng', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  System: { label: 'Hệ thống', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
};

const SEVERITY_BADGE_MAP = {
  CRITICAL: { label: 'Quan trọng', cls: 'bg-rose-50 text-rose-700 border-rose-200', Icon: ShieldAlert },
  WARNING: { label: 'Cảnh báo', cls: 'bg-amber-50 text-amber-800 border-amber-200', Icon: AlertTriangle },
  INFO: { label: 'Thông thường', cls: 'bg-gray-100 text-gray-700 border-gray-200', Icon: Info },
};

const ENTITY_LABELS = {
  Auth: 'Đăng nhập',
  Staff: 'Nhân sự',
  Restaurant: 'Cấu hình nhà hàng',
  Area: 'Khu vực',
  Room: 'Phòng',
  Table: 'Bàn ăn',
  Category: 'Danh mục',
  MenuItem: 'Thực đơn',
  OptionGroup: 'Biến thể & Tùy chọn',
  Ingredient: 'Nguyên liệu kho',
  Recipe: 'Định lượng món',
  PurchaseRequest: 'Yêu cầu nhập kho',
  Asset: 'Dụng cụ & Tài sản',
  Attendance: 'Chấm công',
  ShiftRegistration: 'Đăng ký ca',
  WifiIP: 'IP Wi-Fi',
  Promotion: 'Khuyến mãi',
  Session: 'Phiên bàn',
  Order: 'Đơn gọi món',
  OrderLine: 'Dòng món ăn',
  Invoice: 'Hóa đơn',
  Payment: 'Thanh toán',
};

const formatJson = (val) => {
  if (val === null || val === undefined) return null;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
};

const formatDateTime = (ts) => {
  if (!ts) return '—';
  try {
    return format(new Date(ts), 'dd/MM/yyyy HH:mm:ss');
  } catch {
    return String(ts);
  }
};

export default function ActivityLogManager() {
  const { staff } = useAuthStore();
  const isAdmin = staff?.roleCode === 'RestaurantAdmin';

  const [actorType, setActorType] = useState('ALL');
  const [entityType, setEntityType] = useState('ALL');
  const [severity, setSeverity] = useState('ALL');
  const [action, setAction] = useState('ALL');
  const [entityId, setEntityId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedLogId, setSelectedLogId] = useState(null);

  const {
    data: logsResponse,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [
      'activityLogs',
      actorType,
      entityType,
      severity,
      action,
      entityId,
      startDate,
      endDate,
      search,
      page,
      pageSize,
    ],
    queryFn: () =>
      apiClient
        .get('/activity-logs', {
          params: {
            actorType,
            entityType,
            severity,
            action,
            entityId: entityId || undefined,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            search: search.trim() || undefined,
            page,
            pageSize,
          },
        })
        .then((res) => res?.data || res),
    enabled: isAdmin,
    refetchInterval: 15000,
  });

  const { data: detailData, isLoading: loadingDetail } = useQuery({
    queryKey: ['activityLogDetail', selectedLogId],
    queryFn: () => apiClient.get(`/activity-logs/${selectedLogId}`).then((res) => res?.data || res),
    enabled: Boolean(selectedLogId),
  });

  const logs = logsResponse?.logs || [];
  const pagination = logsResponse?.pagination || { page: 1, pageSize: 20, total: 0, totalPages: 1 };
  const summary = logsResponse?.summary || {
    totalLogs: 0,
    criticalCount: 0,
    warningCount: 0,
    guestCount: 0,
    autoCloseCount: 0,
  };
  const meta = logsResponse?.meta || {
    actorTypes: ['RestaurantAdmin', 'Kitchen', 'Cashier', 'Waiter', 'Guest', 'System'],
    entityTypes: Object.keys(ENTITY_LABELS),
    actions: [],
  };

  const resetFilters = () => {
    setActorType('ALL');
    setEntityType('ALL');
    setSeverity('ALL');
    setAction('ALL');
    setEntityId('');
    setStartDate('');
    setEndDate('');
    setSearch('');
    setPage(1);
  };

  const traceEntity = (eType, eId) => {
    setEntityType(eType || 'ALL');
    setEntityId(eId !== null && eId !== undefined ? String(eId) : '');
    setActorType('ALL');
    setAction('ALL');
    setSeverity('ALL');
    setPage(1);
    setSelectedLogId(null);
  };

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-rose-700 font-bold">
        Chỉ Quản trị viên hệ thống (RestaurantAdmin) mới có quyền truy cập Nhật ký hoạt động.
      </div>
    );
  }

  const selectedLog = detailData?.log || null;
  const relatedLogs = detailData?.relatedLogs || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-800 tracking-tight flex items-center gap-2.5">
            <History className="text-primary" size={26} />
            Nhật ký Hoạt động Hệ thống (Audit Log)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Truy vết đầy đủ mọi thao tác của Admin, Quản lý, Thu ngân, Phục vụ, Khách hàng và Hệ thống tự động
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSeverity(severity === 'CRITICAL' ? 'ALL' : 'CRITICAL');
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
              severity === 'CRITICAL'
                ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
            }`}
          >
            <ShieldAlert size={15} />
            Thao tác quan trọng
          </button>

          <button
            type="button"
            onClick={() => {
              setAction(action === 'SESSION_AUTO_CLOSE_TIMEOUT' ? 'ALL' : 'SESSION_AUTO_CLOSE_TIMEOUT');
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
              action === 'SESSION_AUTO_CLOSE_TIMEOUT'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Clock size={15} />
            Tự đóng bàn 5 phút
          </button>

          <button
            type="button"
            onClick={() => refetch()}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center gap-1.5 transition-colors"
          >
            <RefreshCcw size={14} className={isFetching ? 'animate-spin text-primary' : ''} />
            Làm mới
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Tổng log theo bộ lọc</p>
            <p className="text-2xl font-black text-gray-800 mt-1">{summary.totalLogs}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <History size={22} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Thao tác quan trọng</p>
            <p className="text-2xl font-black text-rose-600 mt-1">{summary.criticalCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert size={22} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Cảnh báo / Rủi ro</p>
            <p className="text-2xl font-black text-amber-600 mt-1">{summary.warningCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertTriangle size={22} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Khách · Tự đóng 5p</p>
            <p className="text-2xl font-black text-sky-700 mt-1">
              {summary.guestCount} <span className="text-sm font-bold text-gray-400">/ {summary.autoCloseCount}</span>
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <Users size={22} />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-gray-400 mr-1 flex items-center gap-1">
              <Filter size={13} /> Actor:
            </span>
            {['ALL', ...(meta.actorTypes || [])].map((actor) => {
              const badge = ACTOR_BADGE_MAP[actor];
              return (
                <button
                  key={actor}
                  type="button"
                  onClick={() => {
                    setActorType(actor);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    actorType === actor
                      ? 'bg-gray-900 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {actor === 'ALL' ? 'Tất cả actor' : badge?.label || actor}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-bold text-gray-500 hover:text-primary flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-gray-50"
          >
            <RotateCcw size={13} /> Đặt lại bộ lọc
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên actor, mô tả, mã bàn/đơn, IP, JSON..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-primary focus:bg-white"
            />
          </div>

          <select
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:border-primary"
          >
            <option value="ALL">Mọi đối tượng</option>
            {(meta.entityTypes || []).map((et) => (
              <option key={et} value={et}>
                {ENTITY_LABELS[et] ? `${ENTITY_LABELS[et]} (${et})` : et}
              </option>
            ))}
          </select>

          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:border-primary"
          >
            <option value="ALL">Mọi hành động</option>
            {(meta.actions || []).map((act) => (
              <option key={act.code} value={act.code}>
                {act.label} ({act.code})
              </option>
            ))}
          </select>

          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:border-primary"
          >
            <option value="ALL">Mọi mức độ</option>
            <option value="CRITICAL">Quan trọng (CRITICAL)</option>
            <option value="WARNING">Cảnh báo (WARNING)</option>
            <option value="INFO">Thông thường (INFO)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-gray-500">
            <span>Từ ngày:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-700"
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-gray-500">
            <span>Đến ngày:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-700"
            />
          </div>
          {entityId && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold border border-primary/20">
              <GitBranch size={12} />
              Đang truy vết: {entityType !== 'ALL' ? entityType : 'Entity'} #{entityId}
              <button
                type="button"
                onClick={() => {
                  setEntityId('');
                  setPage(1);
                }}
                className="hover:text-rose-600 ml-1"
              >
                <X size={13} />
              </button>
            </span>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-extrabold text-gray-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Thời gian</th>
                <th className="py-3.5 px-4">Mức độ</th>
                <th className="py-3.5 px-4">Actor thực hiện</th>
                <th className="py-3.5 px-4">Chi nhánh</th>
                <th className="py-3.5 px-4">Hành động & Đối tượng</th>
                <th className="py-3.5 px-4">Mô tả chi tiết</th>
                <th className="py-3.5 px-4 text-right">Truy vết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    Đang tải nhật ký hoạt động...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-gray-400">
                    Chưa có bản ghi nhật ký nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                logs.map((row) => {
                  const sev = SEVERITY_BADGE_MAP[row.Severity] || SEVERITY_BADGE_MAP.INFO;
                  const SevIcon = sev.Icon;
                  const actorBadge = ACTOR_BADGE_MAP[row.ActorType] || ACTOR_BADGE_MAP.System;

                  return (
                    <tr key={row.LogID} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs font-mono text-gray-600">
                        <div>{formatDateTime(row.Timestamp)}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">Log #{row.LogID}</div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${sev.cls}`}>
                          <SevIcon size={12} />
                          {sev.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${actorBadge.cls}`}>
                            {row.ActorType === 'System' && <Bot size={11} className="mr-1" />}
                            {actorBadge.label}
                          </span>
                          <span className="font-semibold text-gray-800 text-xs">{row.ActorName}</span>
                          {row.IPAddress && (
                            <span className="text-[10px] font-mono text-gray-400 flex items-center gap-1">
                              <Globe size={10} /> {row.IPAddress}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-gray-600">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Store size={12} className="text-gray-400" />
                          BBQ HUY BẢO
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-mono text-[11px] font-bold text-gray-800">{row.Action}</div>
                        <div className="text-[11px] text-gray-500 mt-0.5">
                          {ENTITY_LABELS[row.EntityType] || row.EntityType}
                          {row.EntityID !== null && row.EntityID !== undefined ? ` #${row.EntityID}` : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-[340px]">
                        <p className="text-xs text-gray-700 leading-relaxed line-clamp-2">{row.Description}</p>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLogId(row.LogID)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition-colors"
                        >
                          <Eye size={13} /> Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3.5 border-t border-gray-100 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-gray-500 flex items-center gap-3">
            <span>
              Trang <strong>{pagination.page}</strong> / <strong>{pagination.totalPages}</strong> ({pagination.total} bản ghi)
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs"
            >
              <option value={10}>10 dòng</option>
              <option value={20}>20 dòng</option>
              <option value={50}>50 dòng</option>
              <option value={100}>100 dòng</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50 flex items-center gap-1"
            >
              <ChevronLeft size={14} /> Trước
            </button>
            {Array.from({ length: Math.min(7, pagination.totalPages || 1) }).map((_, i) => {
              const p = i + 1;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`min-w-[30px] h-[30px] px-2 rounded-lg text-xs font-extrabold transition-all ${
                    p === pagination.page
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {p}
                </button>
              );
            })}
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50 flex items-center gap-1"
            >
              Sau <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Detail */}
      {selectedLogId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4" onClick={() => setSelectedLogId(null)}>
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-gray-800 flex items-center gap-2">
                  <History className="text-primary" size={20} />
                  Chi tiết Nhật ký #{selectedLogId}
                </h2>
                {selectedLog && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formatDateTime(selectedLog.Timestamp)} · {selectedLog.Action}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedLogId(null)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {loadingDetail || !selectedLog ? (
                <div className="py-10 text-center text-gray-400">Đang tải chi tiết...</div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs">
                    <div>
                      <span className="text-gray-400 font-bold uppercase">Actor</span>
                      <p className="font-bold text-gray-800 mt-1">
                        {selectedLog.ActorName} ({ACTOR_BADGE_MAP[selectedLog.ActorType]?.label || selectedLog.ActorType})
                      </p>
                      {selectedLog.IPAddress && <p className="font-mono text-gray-500 mt-0.5">IP: {selectedLog.IPAddress}</p>}
                    </div>
                    <div>
                      <span className="text-gray-400 font-bold uppercase">Đối tượng</span>
                      <p className="font-bold text-gray-800 mt-1">
                        {ENTITY_LABELS[selectedLog.EntityType] || selectedLog.EntityType}
                        {selectedLog.EntityID !== null && selectedLog.EntityID !== undefined ? ` #${selectedLog.EntityID}` : ''}
                      </p>
                      <p className="text-gray-500 mt-0.5">{selectedLog.BranchName || 'Toàn chuỗi / Hệ thống'}</p>
                    </div>
                    <div className="flex flex-col items-start md:items-end justify-between">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${(SEVERITY_BADGE_MAP[selectedLog.Severity] || SEVERITY_BADGE_MAP.INFO).cls}`}>
                        {selectedLog.Severity}
                      </span>
                      {selectedLog.EntityID !== null && selectedLog.EntityID !== undefined && (
                        <button
                          type="button"
                          onClick={() => traceEntity(selectedLog.EntityType, selectedLog.EntityID)}
                          className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-white font-bold hover:bg-primary-hover"
                        >
                          <GitBranch size={13} /> Truy vết đối tượng này
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-4 text-sm text-gray-800 font-medium">
                    {selectedLog.Description}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-gray-200 rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-extrabold text-gray-600 uppercase">
                        Dữ liệu trước thay đổi (OldValue)
                      </div>
                      <pre className="p-4 text-xs font-mono text-gray-700 overflow-x-auto bg-white max-h-60">
                        {formatJson(selectedLog.OldValue) || '— Không có —'}
                      </pre>
                    </div>

                    <div className="border border-gray-200 rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-extrabold text-gray-600 uppercase">
                        Dữ liệu sau thay đổi (NewValue)
                      </div>
                      <pre className="p-4 text-xs font-mono text-gray-700 overflow-x-auto bg-white max-h-60">
                        {formatJson(selectedLog.NewValue) || '— Không có —'}
                      </pre>
                    </div>
                  </div>

                  {relatedLogs.length > 0 && (
                    <div>
                      <h3 className="text-xs font-extrabold text-gray-500 uppercase tracking-wider mb-3">
                        Dòng thời gian liên quan ({selectedLog.EntityType} #{selectedLog.EntityID})
                      </h3>
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {relatedLogs.map((rl) => (
                          <div
                            key={rl.LogID}
                            onClick={() => setSelectedLogId(rl.LogID)}
                            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                              rl.LogID === selectedLog.LogID
                                ? 'bg-primary/5 border-primary/40'
                                : 'bg-white border-gray-100 hover:bg-gray-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-gray-800 truncate">{rl.Description}</div>
                              <div className="text-[11px] text-gray-400 mt-0.5">
                                {rl.ActorName} · <span className="font-mono">{rl.Action}</span>
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-gray-500 shrink-0">
                              {formatDateTime(rl.Timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
