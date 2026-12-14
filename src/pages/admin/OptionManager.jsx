import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Layers, Plus, Trash2, CheckCircle2, Edit2, X } from 'lucide-react';

export default function OptionManager() {
  const queryClient = useQueryClient();
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [groupForm, setGroupForm] = useState({ name: '', selectionType: 'SINGLE', isRequired: false, minSelect: 0, maxSelect: 1 });

  const [editingValueId, setEditingValueId] = useState(null);
  const [valueForm, setValueForm] = useState({ groupId: '', name: '', extraPrice: 0 });

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['option-groups'],
    queryFn: () => apiClient.get('/options/groups').then((res) => res.data || []),
  });

  const resetGroupForm = () => {
    setEditingGroupId(null);
    setGroupForm({ name: '', selectionType: 'SINGLE', isRequired: false, minSelect: 0, maxSelect: 1 });
  };

  const resetValueForm = () => {
    setEditingValueId(null);
    setValueForm((prev) => ({ groupId: prev.groupId, name: '', extraPrice: 0 }));
  };

  const createGroupMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/options/groups', payload),
    onSuccess: () => {
      toast.success('Đã tạo nhóm tùy chọn!');
      resetGroupForm();
      queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi tạo nhóm tùy chọn'),
  });

  const updateGroupMutation = useMutation({
    mutationFn: ({ id, payload }) => apiClient.put(`/options/groups/${id}`, payload),
    onSuccess: () => {
      toast.success('Đã cập nhật nhóm tùy chọn!');
      resetGroupForm();
      queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật nhóm tùy chọn'),
  });

  const deleteGroupMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/options/groups/${id}`),
    onSuccess: () => {
      toast.success('Đã ngừng kích hoạt nhóm tùy chọn');
      queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi xóa nhóm tùy chọn'),
  });

  const createValueMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/options/values', payload),
    onSuccess: () => {
      toast.success('Đã thêm giá trị tùy chọn!');
      resetValueForm();
      queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi thêm tùy chọn'),
  });

  const updateValueMutation = useMutation({
    mutationFn: ({ id, payload }) => apiClient.put(`/options/values/${id}`, payload),
    onSuccess: () => {
      toast.success('Đã cập nhật tùy chọn!');
      resetValueForm();
      queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật tùy chọn'),
  });

  const deleteValueMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/options/values/${id}`),
    onSuccess: () => {
      toast.success('Đã ngừng kích hoạt tùy chọn');
      queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi xóa tùy chọn'),
  });

  const handleStartEditGroup = (g) => {
    setEditingGroupId(g.optionGroupId);
    setGroupForm({
      name: g.name,
      selectionType: g.selectionType || 'SINGLE',
      isRequired: Boolean(g.isRequired),
      minSelect: Number(g.minSelect || 0),
      maxSelect: Number(g.maxSelect || 1),
    });
  };

  const handleStartEditValue = (groupId, v) => {
    setEditingValueId(v.optionValueId);
    setValueForm({
      groupId: String(groupId),
      name: v.name,
      extraPrice: Number(v.extraPrice || 0),
    });
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
          <Layers className="text-primary" size={26} /> Quản lý Biến thể & Nhóm tùy chọn món
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Cấu hình Size, Mức độ cay, Topping, Đồ ăn kèm... để gắn vào từng món ăn trong Thực đơn.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form tạo / sửa nhóm tùy chọn */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!groupForm.name.trim()) return;
            if (editingGroupId) {
              updateGroupMutation.mutate({ id: editingGroupId, payload: groupForm });
            } else {
              createGroupMutation.mutate(groupForm);
            }
          }}
          className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-gray-900 flex items-center gap-2">
              {editingGroupId ? <Edit2 size={18} className="text-primary" /> : <Plus size={18} className="text-primary" />}
              {editingGroupId ? `Sửa nhóm tùy chọn #${editingGroupId}` : 'Tạo nhóm tùy chọn mới'}
            </h2>
            {editingGroupId && (
              <button type="button" onClick={resetGroupForm} className="text-xs font-bold text-gray-500 hover:text-gray-800 flex items-center gap-1">
                <X size={14} /> Hủy sửa
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-bold text-gray-600 mb-1">Tên nhóm (VD: Size, Topping)</label>
              <input
                type="text"
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Loại lựa chọn</label>
              <select
                value={groupForm.selectionType}
                onChange={(e) => setGroupForm({ ...groupForm, selectionType: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
              >
                <option value="SINGLE">Chọn 1 (Radio)</option>
                <option value="MULTIPLE">Chọn nhiều (Checkbox)</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupForm.isRequired}
                  onChange={(e) => setGroupForm({ ...groupForm, isRequired: e.target.checked })}
                />
                Bắt buộc chọn
              </label>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Tối thiểu</label>
              <input
                type="number"
                min="0"
                value={groupForm.minSelect}
                onChange={(e) => setGroupForm({ ...groupForm, minSelect: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Tối đa</label>
              <input
                type="number"
                min="1"
                value={groupForm.maxSelect}
                onChange={(e) => setGroupForm({ ...groupForm, maxSelect: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createGroupMutation.isPending || updateGroupMutation.isPending}
            className="w-full py-2.5 bg-primary text-white font-bold rounded-xl text-sm hover:bg-primary-hover"
          >
            {editingGroupId ? 'Lưu cập nhật nhóm' : 'Tạo nhóm tùy chọn'}
          </button>
        </form>

        {/* Form thêm / sửa giá trị tùy chọn */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!valueForm.name.trim()) return;
            if (editingValueId) {
              updateValueMutation.mutate({
                id: editingValueId,
                payload: {
                  name: valueForm.name.trim(),
                  extraPrice: Number(valueForm.extraPrice || 0),
                },
              });
            } else {
              if (!valueForm.groupId) return;
              createValueMutation.mutate({
                optionGroupId: Number(valueForm.groupId),
                name: valueForm.name.trim(),
                extraPrice: Number(valueForm.extraPrice || 0),
              });
            }
          }}
          className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-gray-900 flex items-center gap-2">
              {editingValueId ? <Edit2 size={18} className="text-primary" /> : <CheckCircle2 size={18} className="text-primary" />}
              {editingValueId ? `Sửa tùy chọn #${editingValueId}` : 'Thêm lựa chọn vào nhóm'}
            </h2>
            {editingValueId && (
              <button type="button" onClick={resetValueForm} className="text-xs font-bold text-gray-500 hover:text-gray-800 flex items-center gap-1">
                <X size={14} /> Hủy sửa
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Chọn nhóm</label>
            <select
              value={valueForm.groupId}
              onChange={(e) => setValueForm({ ...valueForm, groupId: e.target.value })}
              disabled={Boolean(editingValueId)}
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white disabled:bg-gray-100"
              required={!editingValueId}
            >
              <option value="">-- Chọn nhóm tùy chọn --</option>
              {groups.map((g) => (
                <option key={g.optionGroupId} value={g.optionGroupId}>{g.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Tên lựa chọn (VD: Size L, Phô mai)</label>
              <input
                type="text"
                value={valueForm.name}
                onChange={(e) => setValueForm({ ...valueForm, name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Phụ thu (VNĐ)</label>
              <input
                type="number"
                min="0"
                step="1000"
                value={valueForm.extraPrice}
                onChange={(e) => setValueForm({ ...valueForm, extraPrice: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createValueMutation.isPending || updateValueMutation.isPending}
            className="w-full py-2.5 bg-gray-900 text-white font-bold rounded-xl text-sm hover:bg-gray-800"
          >
            {editingValueId ? 'Lưu thay đổi tùy chọn' : 'Thêm tùy chọn'}
          </button>
        </form>
      </div>

      {/* Danh sách nhóm */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isLoading ? (
          <p className="text-sm text-gray-400">Đang tải...</p>
        ) : (
          groups.map((g) => (
            <div key={g.optionGroupId} className={`bg-white rounded-2xl border p-4 space-y-3 ${g.isActive ? 'border-gray-200' : 'border-gray-200 opacity-60'}`}>
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-extrabold text-gray-900 flex items-center gap-2">
                    {g.name}
                    {!g.isActive && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-200 text-gray-600">Tạm tắt</span>}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {g.selectionType === 'SINGLE' ? 'Chọn 1' : 'Chọn nhiều'} · {g.isRequired ? 'Bắt buộc' : 'Không bắt buộc'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleStartEditGroup(g)}
                    title="Chỉnh sửa nhóm"
                    className="text-gray-400 hover:text-primary p-1"
                  >
                    <Edit2 size={15} />
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm(`Ngừng kích hoạt nhóm "${g.name}"?`)) deleteGroupMutation.mutate(g.optionGroupId);
                    }}
                    title="Ngừng kích hoạt nhóm"
                    className="text-gray-400 hover:text-red-600 p-1"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                {(g.values || []).map((v) => (
                  <div key={v.optionValueId} className={`flex justify-between items-center bg-gray-50 px-3 py-2 rounded-xl text-xs ${v.isActive === false ? 'opacity-50 line-through' : ''}`}>
                    <span className="font-bold text-gray-800">{v.name}</span>
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-primary">
                        {Number(v.extraPrice) > 0 ? `+${new Intl.NumberFormat('vi-VN').format(v.extraPrice)}đ` : 'Miễn phí'}
                      </span>
                      <button
                        onClick={() => handleStartEditValue(g.optionGroupId, v)}
                        title="Sửa tên / giá phụ thu"
                        className="text-gray-400 hover:text-primary"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Ngừng kích hoạt tùy chọn "${v.name}"?`)) deleteValueMutation.mutate(v.optionValueId);
                        }}
                        title="Ngừng kích hoạt tùy chọn"
                        className="text-gray-400 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
                {(g.values || []).length === 0 && (
                  <p className="text-xs text-gray-400 italic">Chưa có tùy chọn nào.</p>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
