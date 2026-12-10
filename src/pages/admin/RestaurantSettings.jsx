import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Settings, Save, Clock, Receipt, Building2, Flame, Percent } from 'lucide-react';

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
    },
    onError: (err) => toast.error(err.message || 'Lỗi lưu cấu hình'),
  });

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
                <label className="block text-xs font-bold text-gray-600 mb-1.5">URL Logo (tùy chọn)</label>
                <input
                  value={form.logo}
                  onChange={(e) => setForm({ ...form, logo: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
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
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-primary text-white mb-1">
                  {form.logo ? (
                    <img src={form.logo} alt="Logo" className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    <Flame size={20} />
                  )}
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
