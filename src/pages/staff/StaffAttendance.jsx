import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Clock, Wifi, LogIn, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';

export default function StaffAttendance() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['my-attendance'],
    queryFn: () => apiClient.get('/attendance/my').then((res) => res.data),
  });

  const checkInMutation = useMutation({
    mutationFn: () => apiClient.post('/attendance/check-in'),
    onSuccess: (res) => {
      toast.success(res.message || 'Check-in thành công!');
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể check-in'),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => apiClient.post('/attendance/check-out'),
    onSuccess: (res) => {
      toast.success(res.message || 'Check-out thành công!');
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể check-out'),
  });

  const records = data?.records || [];
  const currentIp = data?.currentIp || 'Đang xác định...';
  const openShift = records.find((r) => !r.CheckOutTime);

  const statusBadge = (status) => {
    const map = {
      PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
      CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      REJECTED: 'bg-red-50 text-red-700 border-red-200',
      NEEDS_ADJUSTMENT: 'bg-orange-50 text-orange-700 border-orange-200',
      ADJUSTED: 'bg-blue-50 text-blue-700 border-blue-200',
    };
    return map[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Clock className="text-primary" size={26} /> Chấm Công Cá Nhân (Wi-Fi Nhà Hàng)
          </h1>
          <p className="text-sm text-gray-500 mt-1 flex items-center gap-1.5">
            <Wifi size={15} className="text-primary" /> IP hiện tại máy chủ ghi nhận:
            <code className="px-2 py-0.5 bg-gray-100 rounded font-bold text-gray-800">{currentIp}</code>
          </p>
        </div>

        <div className="flex gap-3">
          {!openShift ? (
            <button
              onClick={() => checkInMutation.mutate()}
              disabled={checkInMutation.isPending}
              className="px-5 py-3 rounded-xl bg-primary text-white font-bold text-sm flex items-center gap-2 hover:bg-primary-hover shadow-sm"
            >
              <LogIn size={18} /> Check-in Vào Ca
            </button>
          ) : (
            <button
              onClick={() => checkOutMutation.mutate()}
              disabled={checkOutMutation.isPending}
              className="px-5 py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-2 hover:bg-emerald-700 shadow-sm"
            >
              <LogOut size={18} /> Check-out Ra Ca
            </button>
          )}
        </div>
      </div>

      {openShift && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-emerald-900 text-sm font-semibold">
          <CheckCircle2 className="text-emerald-600 shrink-0" />
          Bạn đang trong ca làm việc từ {format(new Date(openShift.CheckInTime), 'HH:mm dd/MM/yyyy')} (IP: {openShift.CheckInIP}).
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-100 font-extrabold text-gray-800">
          Lịch sử chấm công
        </div>
        {isLoading ? (
          <p className="p-6 text-center text-gray-400 text-sm">Đang tải...</p>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-sm flex flex-col items-center gap-2">
            <AlertCircle size={28} /> Chưa có dữ liệu chấm công nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 uppercase">
                <tr>
                  <th className="p-3">Ngày</th>
                  <th className="p-3">Giờ vào</th>
                  <th className="p-3">Giờ ra</th>
                  <th className="p-3">Tổng giờ</th>
                  <th className="p-3">IP Check-in</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {records.map((r) => (
                  <tr key={r.AttendanceID}>
                    <td className="p-3 font-bold text-gray-800">{r.WorkDate ? format(new Date(r.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                    <td className="p-3">{r.CheckInTime ? format(new Date(r.CheckInTime), 'HH:mm:ss') : '-'}</td>
                    <td className="p-3">{r.CheckOutTime ? format(new Date(r.CheckOutTime), 'HH:mm:ss') : 'Đang làm'}</td>
                    <td className="p-3 font-bold text-primary">{r.TotalHours ? `${r.TotalHours}h` : '-'}</td>
                    <td className="p-3 font-mono text-gray-500">{r.CheckInIP}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${statusBadge(r.Status)}`}>
                        {r.Status}
                      </span>
                    </td>
                    <td className="p-3 text-gray-500">{r.ReviewNote || r.Note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
