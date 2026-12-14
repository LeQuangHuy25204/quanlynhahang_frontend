import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { 
  Grid, Plus, QrCode, Edit2, Trash2, Check, X, MapPin, 
  Layers, ExternalLink, Printer, Copy, CheckCheck, Sparkles, Download 
} from 'lucide-react';
import { toast } from 'sonner';

export default function TableManager() {
  const queryClient = useQueryClient();
  const { staff } = useAuthStore();
  const isRestaurantAdmin = staff?.roleCode === 'RestaurantAdmin';

  const [selectedAreaFilter, setSelectedAreaFilter] = useState('ALL');
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [roomForm, setRoomForm] = useState({ areaId: '', name: '', capacity: 10 });

  // Modals state
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState(null);
  const [areaName, setAreaName] = useState('');
  const [areaMaxStaff, setAreaMaxStaff] = useState(4);

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [tableForm, setTableForm] = useState({ name: '', areaId: '', roomId: '' });

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [activeQrTable, setActiveQrTable] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const CLOUD_URL = 'https://quanlynhahang-app-production.up.railway.app';
  const qrHostOrigin = isLocalhost ? CLOUD_URL : window.location.origin;

  const { data: areasData, isLoading: loadingAreas } = useQuery({
    queryKey: ['areas'],
    queryFn: () => apiClient.get('/tables/areas').then(res => res.data),
  });
  const areas = areasData || [];

  const { data: roomsData } = useQuery({
    queryKey: ['rooms'],
    queryFn: () => apiClient.get('/tables/rooms').then(res => res.data),
  });
  const rooms = roomsData || [];

  const { data: tablesData, isLoading: loadingTables } = useQuery({
    queryKey: ['tables'],
    queryFn: () => apiClient.get('/tables').then(res => res.data),
  });
  const tables = tablesData || [];

  const createRoomMutation = useMutation({
    mutationFn: (data) => apiClient.post('/tables/rooms', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      toast.success('Thêm phòng thành công!');
      setRoomModalOpen(false);
      setEditingRoom(null);
      setRoomForm({ areaId: '', name: '', capacity: 10 });
    },
    onError: (err) => toast.error(err?.message || 'Lỗi tạo phòng.'),
  });

  const updateRoomMutation = useMutation({
    mutationFn: ({ id, data }) => apiClient.put(`/tables/rooms/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      toast.success('Cập nhật phòng thành công!');
      setRoomModalOpen(false);
      setEditingRoom(null);
    },
    onError: (err) => toast.error(err?.message || 'Lỗi cập nhật phòng.'),
  });

  const deleteRoomMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/tables/rooms/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      toast.success('Đã xóa phòng thành công!');
    },
    onError: (err) => toast.error(err?.message || 'Không thể xóa phòng này.'),
  });

  // Mutations
  const createAreaMutation = useMutation({
    mutationFn: (data) => apiClient.post('/tables/areas', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['areas'] });
      toast.success('Thêm khu vực thành công!');
      setAreaModalOpen(false);
      setAreaName('');
    },
    onError: (err) => toast.error(err?.message || 'Lỗi khi tạo khu vực.'),
  });

  const updateAreaMutation = useMutation({
    mutationFn: ({ id, data }) => apiClient.put(`/tables/areas/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['areas'] });
      toast.success('Cập nhật khu vực thành công!');
      setAreaModalOpen(false);
    },
    onError: (err) => toast.error(err?.message || 'Lỗi cập nhật khu vực.'),
  });

  const deleteAreaMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/tables/areas/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['areas'] });
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      setSelectedAreaFilter('ALL');
      toast.success('Đã xóa khu vực!');
    },
    onError: (err) => toast.error(err?.message || 'Không thể xóa khu vực còn bàn hoạt động.'),
  });

  const createTableMutation = useMutation({
    mutationFn: (data) => apiClient.post('/tables', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      toast.success('Thêm bàn mới và tạo mã QR thành công!');
      setTableModalOpen(false);
    },
    onError: (err) => toast.error(err?.message || 'Lỗi khi thêm bàn.'),
  });

  const updateTableMutation = useMutation({
    mutationFn: ({ id, data }) => apiClient.put(`/tables/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      toast.success('Cập nhật bàn thành công!');
      setTableModalOpen(false);
    },
    onError: (err) => toast.error(err?.message || 'Lỗi cập nhật bàn.'),
  });

  const deleteTableMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/tables/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      toast.success('Đã xóa bàn thành công!');
    },
    onError: (err) => toast.error(err?.message || 'Không thể xóa bàn đang có khách hoặc có lịch sử đơn.'),
  });

  // Handlers
  const handleOpenAddArea = () => {
    setEditingArea(null);
    setAreaName('');
    setAreaMaxStaff(4);
    setAreaModalOpen(true);
  };

  const handleOpenEditArea = (area) => {
    setEditingArea(area);
    setAreaName(area.Name);
    setAreaMaxStaff(Number(area.MaxStaff ?? 4));
    setAreaModalOpen(true);
  };

  const handleSubmitArea = (e) => {
    e.preventDefault();
    if (!areaName.trim()) return toast.error('Vui lòng nhập tên khu vực.');
    const parsedMax = Number(areaMaxStaff) || 4;
    if (editingArea) {
      updateAreaMutation.mutate({ id: editingArea.AreaID, data: { name: areaName.trim(), maxStaff: parsedMax } });
    } else {
      createAreaMutation.mutate({ name: areaName.trim(), maxStaff: parsedMax });
    }
  };

  const handleOpenAddTable = () => {
    setEditingTable(null);
    setTableForm({
      name: '',
      areaId: areas[0]?.AreaID || '',
      roomId: '',
    });
    setTableModalOpen(true);
  };

  const handleOpenEditTable = (table) => {
    setEditingTable(table);
    setTableForm({
      name: table.Name,
      areaId: table.AreaID,
      roomId: table.RoomID || '',
    });
    setTableModalOpen(true);
  };

  const handleSubmitTable = (e) => {
    e.preventDefault();
    if (!tableForm.name.trim() || !tableForm.areaId) {
      return toast.error('Vui lòng nhập tên bàn và chọn khu vực.');
    }
    if (editingTable) {
      updateTableMutation.mutate({
        id: editingTable.TableID,
        data: { name: tableForm.name.trim(), areaId: Number(tableForm.areaId), roomId: tableForm.roomId ? Number(tableForm.roomId) : null }
      });
    } else {
      createTableMutation.mutate({
        areaId: Number(tableForm.areaId),
        roomId: tableForm.roomId ? Number(tableForm.roomId) : null,
        name: tableForm.name.trim(),
      });
    }
  };

  const handleToggleTableActive = (table) => {
    updateTableMutation.mutate({
      id: table.TableID,
      data: { isActive: table.IsActive === 1 ? 0 : 1 }
    });
  };

  const handleViewQr = (table) => {
    setActiveQrTable(table);
    setCopiedLink(false);
    setQrModalOpen(true);
  };

  const effectiveOrigin = (qrHostOrigin || window.location.origin).replace(/\/+$/, '');
  const qrLink = activeQrTable
    ? `${effectiveOrigin}/customer/qr?qr=${encodeURIComponent(activeQrTable.QRCode)}`
    : '';
  const qrImageUrl = activeQrTable 
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(qrLink)}` 
    : '';

  const handleCopyQrLink = () => {
    navigator.clipboard.writeText(qrLink);
    setCopiedLink(true);
    toast.success('Đã copy liên kết gọi món QR của bàn!');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const buildTableQrUrl = (table) =>
    `${effectiveOrigin}/customer/qr?qr=${encodeURIComponent(table.QRCode)}`;

  const buildQrImgSrc = (table, size = 320) =>
    `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(buildTableQrUrl(table))}`;

  const handleDownloadQr = async (table) => {
    try {
      const resp = await fetch(buildQrImgSrc(table, 500));
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `QR_${table.Name.replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Đã tải ảnh mã QR của ${table.Name}`);
    } catch {
      window.open(buildQrImgSrc(table, 500), '_blank', 'noreferrer');
    }
  };

  const handlePrintQr = (tablesToPrint) => {
    const list = Array.isArray(tablesToPrint) ? tablesToPrint : [tablesToPrint];
    if (list.length === 0) return toast.error('Không có bàn nào để in mã QR.');

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return toast.error('Trình duyệt đang chặn cửa sổ bật lên (Popup). Vui lòng cho phép popup để in!');

    const cardsHtml = list
      .map(
        (t) => `
      <div class="qr-card">
        <div class="brand">BBQ HUY BẢO</div>
        <div class="sub">Nhà Hàng Lẩu & Nướng</div>
        <div class="table-name">${t.Name}</div>
        <div class="area-name">${t.AreaName || ''}${t.RoomName ? ` · ${t.RoomName}` : ''}</div>
        <img src="${buildQrImgSrc(t, 360)}" alt="QR ${t.Name}" />
        <div class="hint">Quét mã QR để gọi món tại bàn</div>
        <div class="code">${t.QRCode}</div>
      </div>`
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>In Mã QR Bàn — BBQ HUY BẢO</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; margin: 20px; background: #fff; color: #111; }
            .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 20px; }
            .qr-card { border: 2px solid #ea580c; border-radius: 16px; padding: 18px; text-align: center; page-break-inside: avoid; }
            .brand { font-size: 16px; font-weight: 900; color: #ea580c; letter-spacing: 0.5px; }
            .sub { font-size: 11px; color: #666; margin-bottom: 10px; }
            .table-name { font-size: 22px; font-weight: 900; margin-top: 4px; }
            .area-name { font-size: 12px; font-weight: 700; color: #555; margin-bottom: 12px; }
            img { width: 180px; height: 180px; display: block; margin: 0 auto 10px; }
            .hint { font-size: 12px; font-weight: 700; color: #222; }
            .code { font-size: 10px; font-family: monospace; color: #777; margin-top: 4px; }
            @media print { body { margin: 8mm; } }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>
            const imgs = Array.from(document.images);
            Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })))
              .then(() => { setTimeout(() => { window.print(); }, 200); });
          </script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const filteredTables = tables.filter(t => {
    if (selectedAreaFilter === 'ALL') return true;
    return String(t.AreaID) === String(selectedAreaFilter);
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-800 tracking-tight flex items-center gap-2">
            <Grid className="text-primary" size={26} />
            Quản lý Bàn & Khu vực
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Thiết lập sơ đồ khu vực, bàn phục vụ và mã QR gọi món cho khách hàng
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => handlePrintQr(filteredTables)}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition-all"
          >
            <Printer size={16} className="text-primary" /> In tất cả QR
          </button>

          <button
            onClick={handleOpenAddArea}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition-all"
          >
            <Plus size={16} /> Khu vực
          </button>

          <button
            onClick={() => { setEditingRoom(null); setRoomForm({ areaId: areas[0]?.AreaID || '', name: '', capacity: 10 }); setRoomModalOpen(true); }}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition-all"
          >
            <Plus size={16} /> Phòng
          </button>

          <button
            onClick={handleOpenAddTable}
            className="bg-primary hover:bg-primary-hover text-white text-sm font-bold px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-2 transition-all active:scale-95"
          >
            <Plus size={18} /> Thêm bàn
          </button>
        </div>
      </div>

      {/* Area Tabs / Filter Bar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="flex items-center gap-2 overflow-x-auto w-full pb-1">
          <button
            onClick={() => setSelectedAreaFilter('ALL')}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              selectedAreaFilter === 'ALL'
                ? 'bg-gray-800 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Tất cả khu vực ({tables.length} bàn)
          </button>

          {areas.map((a) => (
            <div key={a.AreaID} className="flex items-center">
              <button
                onClick={() => setSelectedAreaFilter(a.AreaID)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  String(selectedAreaFilter) === String(a.AreaID)
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <span>{a.Name}</span>
                <span className="opacity-75 text-[10px]">
                  ({tables.filter(t => t.AreaID === a.AreaID).length})
                </span>
              </button>
              <button
                onClick={() => handleOpenEditArea(a)}
                title="Sửa tên khu vực"
                className="p-1.5 text-gray-400 hover:text-gray-700 ml-0.5"
              >
                <Edit2 size={13} />
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Xóa khu vực "${a.Name}"?`)) deleteAreaMutation.mutate(a.AreaID);
                }}
                title="Xóa khu vực"
                className="p-1.5 text-gray-400 hover:text-red-600"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Rooms Strip (Quản lý phòng VIP / phòng riêng) */}
      {rooms.length > 0 && (
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider mb-2.5">
            Phòng phục vụ ({rooms.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {rooms.map((rm) => (
              <div
                key={rm.RoomID}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 text-xs"
              >
                <span className="font-bold text-gray-800">{rm.Name}</span>
                <span className="text-gray-400">· {rm.AreaName || ''} · {rm.Capacity || 10} khách</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoom(rm);
                    setRoomForm({ areaId: String(rm.AreaID || ''), name: rm.Name || '', capacity: rm.Capacity || 10 });
                    setRoomModalOpen(true);
                  }}
                  title="Sửa phòng"
                  className="text-gray-400 hover:text-primary"
                >
                  <Edit2 size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Xóa phòng "${rm.Name}"?`)) deleteRoomMutation.mutate(rm.RoomID);
                  }}
                  title="Xóa phòng"
                  className="text-gray-400 hover:text-red-600"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tables Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {loadingTables ? (
          <div className="col-span-full py-12 text-center text-gray-400 font-medium">
            Đang tải danh sách bàn...
          </div>
        ) : filteredTables.length === 0 ? (
          <div className="col-span-full py-12 text-center text-gray-400 font-medium bg-white rounded-2xl border border-gray-100">
            Không có bàn nào trong khu vực này. Nhấn "Thêm bàn" để tạo bàn mới!
          </div>
        ) : (
          filteredTables.map((table) => {
            const isAvailable = table.IsActive === 1;

            return (
              <div
                key={table.TableID}
                className={`p-5 rounded-2xl bg-white border transition-all hover:shadow-md flex flex-col justify-between ${
                  isAvailable ? 'border-gray-100' : 'border-gray-200 bg-gray-50/70 opacity-75'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-black text-lg text-gray-800">{table.Name}</h3>
                      <p className="text-xs text-primary font-bold mt-0.5">{table.AreaName}</p>
                    </div>

                    <button
                      onClick={() => handleToggleTableActive(table)}
                      title={isAvailable ? 'Nhấn để khóa bàn' : 'Nhấn để mở bàn'}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                        isAvailable 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' 
                          : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                      }`}
                    >
                      {isAvailable ? 'Đang hoạt động' : 'Đang tạm khóa'}
                    </button>
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                    <span>Mã QR:</span>
                    <span className="font-mono font-bold text-gray-700">{table.QRCode || 'N/A'}</span>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleViewQr(table)}
                    className="flex-1 py-2 px-3 rounded-xl bg-primary-subtle text-primary text-xs font-bold hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-1.5"
                  >
                    <QrCode size={15} /> Xem mã QR
                  </button>

                  <button
                    onClick={() => handleOpenEditTable(table)}
                    title="Chỉnh sửa tên bàn"
                    className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <Edit2 size={15} />
                  </button>

                  <button
                    onClick={() => {
                      if (window.confirm(`Xóa bàn "${table.Name}"?`)) deleteTableMutation.mutate(table.TableID);
                    }}
                    title="Xóa bàn"
                    className="p-2 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: Thêm / Sửa Khu vực */}
      {areaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="font-black text-base text-gray-800">
                {editingArea ? 'Sửa Tên Khu Vực' : 'Thêm Khu Vực Mới'}
              </h2>
              <button onClick={() => setAreaModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitArea} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Tên khu vực *</label>
                <input
                  type="text"
                  required
                  value={areaName}
                  onChange={(e) => setAreaName(e.target.value)}
                  placeholder="VD: Khu VIP, Tầng 1, Ngoài trời..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Số nhân viên tối đa mỗi ca</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={areaMaxStaff}
                  onChange={(e) => setAreaMaxStaff(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAreaModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createAreaMutation.isPending || updateAreaMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-hover"
                >
                  {createAreaMutation.isPending || updateAreaMutation.isPending ? 'Đang lưu...' : 'Lưu khu vực'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Thêm / Sửa Bàn */}
      {tableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="font-black text-base text-gray-800">
                {editingTable ? 'Sửa Thông Tin Bàn' : 'Thêm Bàn Mới'}
              </h2>
              <button onClick={() => setTableModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitTable} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Tên bàn *</label>
                <input
                  type="text"
                  required
                  value={tableForm.name}
                  onChange={(e) => setTableForm({ ...tableForm, name: e.target.value })}
                  placeholder="VD: Bàn 01, Bàn VIP 2..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Khu vực *</label>
                <select
                  value={tableForm.areaId}
                  onChange={(e) => setTableForm({ ...tableForm, areaId: e.target.value, roomId: '' })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary bg-white"
                >
                  {areas.map((a) => (
                    <option key={a.AreaID} value={a.AreaID}>
                      {a.Name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Phòng phục vụ (tùy chọn)</label>
                <select
                  value={tableForm.roomId}
                  onChange={(e) => setTableForm({ ...tableForm, roomId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary bg-white"
                >
                  <option value="">-- Không thuộc phòng riêng --</option>
                  {rooms
                    .filter((r) => !tableForm.areaId || String(r.AreaID) === String(tableForm.areaId))
                    .map((r) => (
                      <option key={r.RoomID} value={r.RoomID}>
                        {r.Name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTableModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createTableMutation.isPending || updateTableMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-hover"
                >
                  {createTableMutation.isPending || updateTableMutation.isPending ? 'Đang lưu...' : 'Lưu bàn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Xem & In Mã QR của Bàn */}
      {qrModalOpen && activeQrTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden p-6 text-center animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs font-bold px-2.5 py-1 bg-primary-subtle text-primary rounded-lg">
                {activeQrTable.AreaName}
              </span>
              <button onClick={() => setQrModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            <h3 className="font-black text-2xl text-gray-800 tracking-tight">{activeQrTable.Name}</h3>
            <p className="text-xs text-gray-400 mt-1">Quét mã QR để mở bàn & đặt món</p>

            <div className="my-5 p-5 bg-gray-50 rounded-2xl border border-gray-100 flex flex-col items-center justify-center shadow-inner">
              <img
                src={qrImageUrl}
                alt={`Mã QR ${activeQrTable.Name}`}
                className="w-48 h-48 rounded-xl shadow-xs bg-white p-2"
              />
              <p className="mt-2.5 text-[11px] font-mono text-gray-500 font-bold">
                Mã định danh: {activeQrTable.QRCode}
              </p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handlePrintQr(activeQrTable)}
                  className="py-2.5 px-3 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
                >
                  <Printer size={15} /> In mã QR
                </button>
                <button
                  onClick={() => handleDownloadQr(activeQrTable)}
                  className="py-2.5 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1.5 transition-all"
                >
                  <Download size={15} /> Tải ảnh QR
                </button>
              </div>

              <button
                onClick={handleCopyQrLink}
                className="w-full py-2.5 px-4 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-2 transition-all"
              >
                {copiedLink ? <CheckCheck size={16} className="text-emerald-600" /> : <Copy size={16} />}
                {copiedLink ? 'Đã sao chép liên kết!' : 'Sao chép liên kết QR'}
              </button>

              <a
                href={qrLink}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold flex items-center justify-center gap-2 transition-all"
              >
                <ExternalLink size={16} /> Mở trang gọi món của bàn này
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Thêm / Sửa Phòng */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="font-black text-base text-gray-800">{editingRoom ? 'Chỉnh Sửa Phòng' : 'Thêm Phòng Phục Vụ'}</h2>
              <button onClick={() => { setRoomModalOpen(false); setEditingRoom(null); }} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!roomForm.areaId || !roomForm.name.trim()) return;
                const payload = {
                  areaId: Number(roomForm.areaId),
                  name: roomForm.name.trim(),
                  capacity: Number(roomForm.capacity || 10),
                };
                if (editingRoom) {
                  updateRoomMutation.mutate({ id: editingRoom.RoomID, data: payload });
                } else {
                  createRoomMutation.mutate(payload);
                }
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Thuộc khu vực *</label>
                <select
                  value={roomForm.areaId}
                  onChange={(e) => setRoomForm({ ...roomForm, areaId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white"
                  required
                >
                  <option value="">-- Chọn khu vực --</option>
                  {areas.map((a) => <option key={a.AreaID} value={a.AreaID}>{a.Name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Tên phòng (VD: Phòng VIP 01) *</label>
                <input
                  value={roomForm.name}
                  onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Sức chứa</label>
                <input
                  type="number"
                  min="1"
                  value={roomForm.capacity}
                  onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-primary text-white text-xs font-bold">
                Lưu phòng
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
