import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Settings, Save, Clock, Receipt, Building2, Percent, Upload, RotateCcw, Image as ImageIcon } from 'lucide-react';
import BrandLogo from '../../components/BrandLogo';

export default function RestaurantSettings() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: 'BBQ HUY BẢO',
    description: 'Nhà hàng Lẩu & Nướng BBQ',
    address: '',
    phone: '',
    taxCode: '',
    logo: '',
    vatRate: 8,
    serviceFeeRate: 5,
    startHour: '17:00',
    kitchenCloseHour: '23:00',
    endHour: '01:00',
  });

  const { data: restaurant, isLoading } = useQuery({
    queryKey: ['restaurant-info'],
    queryFn: () => apiClient.get('/restaurant').then((res) => res.data),
  });

  useEffect(() => {
    if (restaurant) {
      setForm({
        name: restaurant.Name || 'BBQ HUY BẢO',
        description: restaurant.Description || '',
        address: restaurant.Address || '',
        phone: restaurant.Phone || '',
        taxCode: restaurant.TaxCode || '',
        logo: restaurant.Logo || '',
        vatRate: restaurant.VATRate ?? 8,
        serviceFeeRate: restaurant.ServiceFeeRate ?? 5,
        startHour: restaurant.StartHour || (restaurant.BussinessStartHour ? String(restaurant.BussinessStartHour).slice(0, 5) : '17:00'),
        kitchenCloseHour: restaurant.KitchenCloseHourShort || (restaurant.KitchenCloseHour ? String(restaurant.KitchenCloseHour).slice(0, 5) : '23:00'),
        endHour: restaurant.EndHour || (restaurant.ClosingHour ? String(restaurant.ClosingHour).slice(0, 5) : '01:00'),
      });
    }
  }, [restaurant]);

  const updateMutation = useMutation({
    mutationFn: (payload) => apiClient.put('/restaurant', payload),
    onSuccess: () => {
      toast.success('Đã lưu cấu hình nhà hàng!');
      queryClient.invalidateQueries({ queryKey: ['restaurant-info'] });
      queryClient.invalidateQueries({ queryKey: ['restaurant-brand'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi lưu cấu hình'),
  });

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh (PNG, JPG, WebP, SVG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png', 0.9);
        setForm((prev) => ({ ...prev, logo: dataUrl }));
        toast.success('Đã tải ảnh Logo! Nhấn "Lưu cấu hình" để áp dụng toàn hệ thống.');
      };
      img.onerror = () => toast.error('Không thể đọc tệp ảnh này.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  if (isLoading) return <div className="p-8 text-gray-400 text-sm">Đang tải cấu hình...</div>;

  const sampleSubTotal = 1000000;
  const sampleServiceFee = Math.round(sampleSubTotal * ((Number(form.serviceFeeRate) || 0) / 100));
  const sampleVat = Math.round((sampleSubTotal + sampleServiceFee) * ((Number(form.vatRate) || 0) / 100));
  const sampleTotal = sampleSubTotal + sampleServiceFee + sampleVat;
  const fmtVnd = (v) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(v);

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-primary/10 text-primary">
              <Settings size={24} />
            </span>
            Cấu hình Nhà hàng {form.name || 'BBQ HUY BẢO'}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Quản lý thông tin hiển thị trên hóa đơn, thuế VAT, phí phục vụ và khung giờ hoạt động của nhà hàng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              startHour: '17:00',
              kitchenCloseHour: '23:00',
              endHour: '01:00',
            }));
            toast.info('Đã điền khung giờ chuẩn Lẩu Nướng: 17:00 – 01:00 (Đóng bếp 23:00). Nhấn "Lưu cấu hình" để áp dụng.');
          }}
          className="px-4 py-2.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold flex items-center gap-2 self-start sm:self-auto transition-colors"
        >
          <Clock size={15} /> Áp dụng giờ chuẩn (17:00 – 01:00)
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate({
            ...form,
            vatRate: Number(form.vatRate),
            serviceFeeRate: Number(form.serviceFeeRate),
          });
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Cột trái: Form cấu hình */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Thông tin định danh */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-6 space-y-4">
            <h2 className="text-base font-bold text-gray-800 flex items-center gap-2 border-b border-gray-100 pb-3">
              <Building2 size={18} className="text-primary" /> Thông tin định danh & Hóa đơn
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Tên nhà hàng *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Mô tả / Slogan nhà hàng</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Ví dụ: Nhà hàng Lẩu & Nướng Than Hoa Không Khói"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Địa chỉ *</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Số điện thoại hotline *</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Mã số thuế</label>
                <input
                  value={form.taxCode}
                  onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-600 mb-2">Logo Nhà hàng</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
                  <BrandLogo size={64} src={form.logo} className="ring-2 ring-white shadow-sm" />
                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-white border border-gray-200 hover:border-primary hover:text-primary text-xs font-bold text-gray-700 inline-flex items-center gap-1.5 transition-colors">
                        <Upload size={14} /> Tải ảnh Logo lên
                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                      </label>
                      {form.logo && (
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, logo: '' }))}
                          className="px-3 py-2 rounded-xl bg-white border border-gray-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-xs font-semibold text-gray-600 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw size={14} /> Dùng Logo mặc định
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <ImageIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        value={form.logo?.startsWith('data:image') ? '' : form.logo}
                        onChange={(e) => setForm({ ...form, logo: e.target.value })}
                        placeholder={form.logo?.startsWith('data:image') ? 'Đang dùng ảnh Logo tải lên từ máy' : 'Hoặc dán URL hình ảnh Logo (https://...)'}
                        className="w-full pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Thuế, Phí & Khung giờ */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-6 space-y-4">
            <h2 className="text-base font-bold text-gray-800 flex items-center gap-2 border-b border-gray-100 pb-3">
              <Percent size={18} className="text-primary" /> Thuế, Phí phục vụ & Khung giờ hoạt động
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Thuế VAT (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={form.vatRate}
                  onChange={(e) => setForm({ ...form, vatRate: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Phí phục vụ (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={form.serviceFeeRate}
                  onChange={(e) => setForm({ ...form, serviceFeeRate: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Giờ mở cửa</label>
                <input
                  type="time"
                  value={form.startHour}
                  onChange={(e) => setForm({ ...form, startHour: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Giờ đóng bếp</label>
                <input
                  type="time"
                  value={form.kitchenCloseHour}
                  onChange={(e) => setForm({ ...form, kitchenCloseHour: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Giờ đóng cửa</label>
                <input
                  type="time"
                  value={form.endHour}
                  onChange={(e) => setForm({ ...form, endHour: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="px-6 py-3 bg-primary text-white font-bold rounded-xl text-sm flex items-center gap-2 hover:bg-primary-hover shadow-sm transition-all active:scale-95 disabled:opacity-50"
              >
                <Save size={16} /> {updateMutation.isPending ? 'Đang lưu...' : 'Lưu cấu hình'}
              </button>
            </div>
          </div>
        </div>

        {/* Cột phải: Xem trước Hóa đơn */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-6 space-y-4 sticky top-6">
            <h2 className="text-base font-bold text-gray-800 flex items-center gap-2 border-b border-gray-100 pb-3">
              <Receipt size={18} className="text-primary" /> Xem trước trên Hóa đơn thanh toán
            </h2>

            <div className="bg-gray-50 rounded-2xl border border-dashed border-gray-300 p-5 space-y-4 font-mono text-xs text-gray-700">
              <div className="text-center space-y-1 border-b border-dashed border-gray-300 pb-3">
                <div className="flex justify-center mb-1">
                  <BrandLogo size={44} src={form.logo} />
                </div>
                <p className="text-sm font-extrabold text-gray-900 uppercase">{form.name || 'BBQ HUY BẢO'}</p>
                {form.description && <p className="text-[11px] text-gray-500">{form.description}</p>}
                <p className="text-[11px] text-gray-600">{form.address || 'Chưa cập nhật địa chỉ'}</p>
                <p className="text-[11px] text-gray-600">
                  ĐT: {form.phone || '---'} · MST: {form.taxCode || '---'}
                </p>
                <p className="text-[11px] text-amber-700 font-semibold pt-0.5">
                  Giờ phục vụ: {form.startHour} – {form.endHour} (Đóng bếp {form.kitchenCloseHour})
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-500">Tạm tính (ví dụ đơn 1.000.000đ):</span>
                  <span className="font-semibold">{fmtVnd(sampleSubTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Phí phục vụ ({Number(form.serviceFeeRate) || 0}%):</span>
                  <span className="font-semibold">{fmtVnd(sampleServiceFee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Thuế VAT ({Number(form.vatRate) || 0}%):</span>
                  <span className="font-semibold">{fmtVnd(sampleVat)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-dashed border-gray-300 text-sm font-extrabold text-gray-900">
                  <span>TỔNG THANH TOÁN:</span>
                  <span className="text-primary">{fmtVnd(sampleTotal)}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-gray-400">
              Mọi thay đổi về thuế VAT và phí phục vụ sẽ tự động áp dụng cho các hóa đơn mới ngay sau khi lưu.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
