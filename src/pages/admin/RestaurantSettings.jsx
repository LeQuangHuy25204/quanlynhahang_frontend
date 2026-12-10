import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Settings, Save } from 'lucide-react';

export default function RestaurantSettings() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    address: '',
    phone: '',
    taxCode: '',
    vatRate: 8,
    serviceFeeRate: 5,
    startHour: '09:00',
    endHour: '22:00',
  });

  const { data: restaurant, isLoading } = useQuery({
    queryKey: ['restaurant-info'],
    queryFn: () => apiClient.get('/restaurant').then((res) => res.data),
  });

  useEffect(() => {
    if (restaurant) {
      setForm({
        name: restaurant.Name || '',
        address: restaurant.Address || '',
        phone: restaurant.Phone || '',
        taxCode: restaurant.TaxCode || '',
        vatRate: restaurant.VATRate ?? 8,
        serviceFeeRate: restaurant.ServiceFeeRate ?? 5,
        startHour: restaurant.StartHour || '09:00',
        endHour: restaurant.EndHour || '22:00',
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

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
          <Settings className="text-primary" size={26} /> Cấu hình Nhà hàng BBQ HUY BẢO
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Thông tin hiển thị trên hóa đơn, thuế VAT, phí phục vụ và giờ hoạt động.
        </p>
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
        className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-600 mb-1">Tên nhà hàng</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" required />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-600 mb-1">Địa chỉ</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Số điện thoại</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Mã số thuế</label>
            <input value={form.taxCode} onChange={(e) => setForm({ ...form, taxCode: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm font-mono" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Thuế VAT (%)</label>
            <input type="number" step="0.5" min="0" value={form.vatRate} onChange={(e) => setForm({ ...form, vatRate: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Phí phục vụ (%)</label>
            <input type="number" step="0.5" min="0" value={form.serviceFeeRate} onChange={(e) => setForm({ ...form, serviceFeeRate: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Giờ mở cửa</label>
            <input value={form.startHour} onChange={(e) => setForm({ ...form, startHour: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Giờ đóng cửa</label>
            <input value={form.endHour} onChange={(e) => setForm({ ...form, endHour: e.target.value })} className="w-full px-3 py-2.5 border rounded-xl text-sm" />
          </div>
        </div>

        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="px-6 py-3 bg-primary text-white font-bold rounded-xl text-sm flex items-center gap-2 hover:bg-primary-hover"
        >
          <Save size={16} /> Lưu cấu hình
        </button>
      </form>
    </div>
  );
}
