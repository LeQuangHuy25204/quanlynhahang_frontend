import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSessionStore } from '../../store/sessionStore';
import { useCartStore } from '../../store/cartStore';
import apiClient from '../../api/client';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, UtensilsCrossed, Bell, ShoppingCart, Minus, X, KeyRound, Copy } from 'lucide-react';
import { toast } from 'sonner';

export default function Menu() {
  const navigate = useNavigate();
  const { status, sessionId, joinCode, expiresAt, setSession, clearSession, table } = useSessionStore();
  const cartItems = useCartStore(state => state.items);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [activeTag, setActiveTag] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const addItem = useCartStore(state => state.addItem);

  useEffect(() => {
    if (status !== 0) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [status]);

  const remainingSeconds =
    status === 0 && expiresAt
      ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000))
      : null;
  const formatCountdown = (secs) => {
    if (secs === null || secs === undefined) return '';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleItemClick = (item) => {
    if (status === 0) {
      toast.error('Bàn chưa được mở. Vui lòng đợi.');
      return;
    }
    if (!item.isAvailable || item.isOutOfStock) {
      toast.error(`Món "${item.name}" hiện đã hết hàng.`);
      return;
    }
    setSelectedItem(item);
  };

  const handleQuickAdd = (item, e) => {
    if (e) e.stopPropagation();
    if (status === 0) {
      toast.error('Bàn chưa được mở. Vui lòng đợi.');
      return;
    }
    if (!item.isAvailable || item.isOutOfStock) {
      toast.error(`Món "${item.name}" hiện đã hết hàng.`);
      return;
    }
    if (item.stockQuantity !== null && item.stockQuantity !== undefined) {
      const inCart = cartItems.find((c) => c.menuItemId === item.menuItemId)?.quantity || 0;
      if (inCart + 1 > item.stockQuantity) {
        toast.error(`Món "${item.name}" chỉ còn ${item.stockQuantity} ${item.unit || 'phần'}.`);
        return;
      }
    }
    if (item.isWeightBased || (item.optionGroups && item.optionGroups.length > 0)) {
      setSelectedItem(item);
    } else {
      addItem({ ...item, basePrice: item.basePrice ?? item.finalPrice, optionsTotalPrice: 0, quantity: 1, note: '' });
      toast.success(`Đã thêm ${item.name} vào giỏ`);
    }
  };

  const handleCallStaff = () => {
    toast.success(`Đã gửi tín hiệu chuông! Nhân viên phục vụ sẽ đến ${table?.tableName || 'bàn bạn'} ngay.`);
  };

  // Calculate cart total
  const cartTotal = cartItems.reduce((sum, item) => sum + (item.finalPrice * item.quantity), 0);

  // Poll session status every 3 seconds if waiting
  const { participantId } = useSessionStore();
  useQuery({
    queryKey: ['sessionStatusMenu', sessionId, participantId],
    queryFn: async () => {
      const res = await apiClient.get(`/sessions/${sessionId}?participantId=${participantId || ''}`);
      const sessionData = res.data || res;
      if (sessionData.Status === 2) {
        toast.error('Phiên chờ mở bàn đã tự động đóng sau 5 phút do chưa được nhân viên mở bàn. Vui lòng quét lại mã QR.');
        clearSession();
        navigate('/customer/qr');
        return sessionData;
      }
      if (sessionData.Status !== status || sessionData.JoinCode !== joinCode || sessionData.ExpiresAt !== expiresAt) {
        setSession({
          status: sessionData.Status,
          expiresAt: sessionData.ExpiresAt ?? null,
          joinCode: sessionData.JoinCode || joinCode,
          participantCount: sessionData.participantCount || 0,
          participants: sessionData.participants || [],
        });
      }
      return sessionData;
    },
    refetchInterval: status === 0 ? 3000 : false,
    enabled: !!sessionId && status === 0,
  });

  
  const { data: menuData, isLoading } = useQuery({
    queryKey: ['menu'],
    queryFn: () => apiClient.get('/menu').then(res => res.data),
    refetchInterval: 10000,
  });

  if (isLoading) return <div className="p-10 text-center text-gray-500">Đang tải thực đơn...</div>;
  if (!menuData) return <div className="p-10 text-center text-gray-500">Không thể tải thực đơn</div>;

  const categories = menuData.categories || [];
  const tags = menuData.tags || [];
  
  // Filter logic
  let displayItems = [];
  if (activeCategory === 'all') {
    categories.forEach(cat => displayItems.push(...cat.items));
  } else {
    const cat = categories.find(c => c.categoryId === activeCategory);
    if (cat) displayItems = [...cat.items];
  }

  if (activeTag !== 'all') {
    displayItems = displayItems.filter(item => (item.tags || []).some(t => t.tagId === activeTag));
  }
  
  if (searchTerm) {
    displayItems = displayItems.filter(item => item.name.toLowerCase().includes(searchTerm.toLowerCase()));
  }

  return (
    <div className="flex flex-col min-h-screen bg-bg-page relative pb-52">
      {/* Top Warning if Waiting */}
      {status === 0 && (
        <div className="bg-warning text-white p-3 text-center text-[13px] font-bold z-20 sticky top-0 shadow-sm">
          Vui lòng đợi nhân viên xác nhận mở bàn để nhận Mã tham gia và gọi món
          {remainingSeconds !== null ? ` (tự đóng sau ${formatCountdown(remainingSeconds)})` : ''}.
        </div>
      )}

      {/* Search & Categories */}
      <div className="bg-white px-6 pb-2 pt-4 sticky top-0 z-10 shadow-sm">
        <div className="relative mb-4">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-tertiary" size={18} />
          <input 
            type="text" 
            placeholder="Tìm món trong thực đơn..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3.5 bg-bg-page border border-border rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
          />
        </div>
        
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-6 px-6">
          <button
            onClick={() => setActiveCategory('all')}
            className={`whitespace-nowrap px-5 py-2 rounded-full text-[13px] font-bold transition-all ${
              activeCategory === 'all' 
                ? 'bg-primary text-white shadow-md shadow-primary/30' 
                : 'bg-white border border-border text-text-secondary hover:bg-gray-50'
            }`}
          >
            Tất cả
          </button>
          {categories.map(cat => (
            <button
              key={cat.categoryId}
              onClick={() => setActiveCategory(cat.categoryId)}
              className={`whitespace-nowrap px-5 py-2 rounded-full text-[13px] font-bold transition-all ${
                activeCategory === cat.categoryId 
                  ? 'bg-primary text-white shadow-md shadow-primary/30' 
                  : 'bg-white border border-border text-text-secondary hover:bg-gray-50'
              }`}
            >
              {cat.categoryName}
            </button>
          ))}
        </div>

        {tags.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 -mx-6 px-6">
            <button
              onClick={() => setActiveTag('all')}
              className={`whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                activeTag === 'all'
                  ? 'bg-gray-800 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Tất cả tag
            </button>
            {tags.map(t => (
              <button
                key={t.tagId}
                onClick={() => setActiveTag(activeTag === t.tagId ? 'all' : t.tagId)}
                className={`whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  activeTag === t.tagId
                    ? 'bg-primary text-white'
                    : 'bg-orange-50 text-orange-700 border border-orange-200/70'
                }`}
              >
                #{t.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Menu Items */}
      <div className="px-6 py-6">
        <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-4">
          {activeCategory === 'all' ? (searchTerm ? 'KẾT QUẢ TÌM KIẾM' : 'MÓN PHỔ BIẾN') : categories.find(c => c.categoryId === activeCategory)?.categoryName}
        </div>
        
        <div className="flex flex-col gap-4">
          {displayItems.map(item => {
            const outOfStock = !item.isAvailable || item.isOutOfStock;
            return (
            <div 
              key={item.menuItemId} 
              className={`bg-white rounded-[20px] p-3 shadow-sm border border-border flex gap-4 items-center transition-transform group ${
                outOfStock ? 'opacity-60 cursor-not-allowed bg-gray-50' : 'active:scale-[0.98] cursor-pointer'
              }`} 
              onClick={() => handleItemClick(item)}
            >
              <div className="w-[84px] h-[84px] bg-bg-page rounded-[14px] overflow-hidden flex-shrink-0 relative">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.name} className={`w-full h-full object-cover transition-transform duration-300 ${outOfStock ? 'grayscale' : 'group-hover:scale-105'}`} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-text-tertiary">
                    <UtensilsCrossed size={24} opacity={0.5}/>
                  </div>
                )}
                {outOfStock ? (
                  <span className="absolute inset-0 bg-black/55 text-white text-[10px] font-black flex items-center justify-center tracking-wider">
                    HẾT MÓN
                  </span>
                ) : item.isWeightBased && (
                  <span className="absolute top-1 right-1 bg-info text-white text-[9px] px-1.5 py-0.5 rounded-md font-bold shadow-sm">
                    CÂN
                  </span>
                )}
              </div>
              
              <div className="flex-1 min-w-0 py-1">
                <h3 className="text-[15px] font-bold text-text-primary leading-tight truncate">{item.name}</h3>
                <p className="text-[12px] text-text-tertiary leading-snug mt-1 line-clamp-2 pr-8">{item.description || 'Món ăn đặc trưng của nhà hàng BBQ'}</p>
                {(item.tags || []).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {item.tags.slice(0, 3).map((t) => (
                      <span key={t.tagId} className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-orange-50 text-orange-700">
                        #{t.name}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 flex-wrap mt-2">
                  <p className="text-primary font-bold text-[14px]">
                    {new Intl.NumberFormat('vi-VN').format(item.finalPrice)}đ
                  </p>
                  {outOfStock ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                      Tạm hết
                    </span>
                  ) : item.isLowStock ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      Sắp hết · còn {item.stockQuantity} {item.unit || 'phần'}
                    </span>
                  ) : item.stockQuantity !== null && item.stockQuantity !== undefined ? (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      Còn {item.stockQuantity} {item.unit || 'phần'}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="self-end pr-2 pb-1">
                <button 
                  onClick={(e) => handleQuickAdd(item, e)}
                  className="w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center shadow-md shadow-primary/30 hover:bg-primary-hover active:scale-90 transition-all disabled:opacity-40 disabled:bg-gray-400 disabled:shadow-none"
                  disabled={status === 0 || outOfStock}
                  title={outOfStock ? 'Món đã hết' : 'Thêm nhanh 1 phần'}
                >
                  <Plus size={16} strokeWidth={3} />
                </button>
              </div>
            </div>
            );
          })}
          
          {displayItems.length === 0 && (
            <div className="text-center py-12 text-text-tertiary text-[14px]">
              Không tìm thấy món ăn nào.
            </div>
          )}
        </div>
      </div>

      {/* Floating Cart & Staff Button */}
      {status === 1 && (
        <div className="fixed bottom-[100px] left-0 right-0 mx-auto max-w-md px-6 z-30 flex flex-col items-end gap-3 pointer-events-none">
          <button 
            onClick={handleCallStaff}
            className="pointer-events-auto bg-white text-primary border border-border shadow-lg px-5 py-2.5 rounded-full font-bold text-[13px] flex items-center gap-2 hover:bg-gray-50 active:scale-95 transition-all"
          >
            <Bell size={16} /> Gọi nhân viên
          </button>
          
          {cartItems.length > 0 && (
            <div 
              onClick={() => navigate('/customer/cart')}
              className="pointer-events-auto w-full bg-primary text-white p-1 rounded-2xl shadow-xl shadow-primary/30 flex items-center p-1 cursor-pointer active:scale-[0.98] transition-transform"
            >
               <div className="flex-1 flex items-center gap-3 pl-4">
                  <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center font-bold text-[13px]">
                    {cartItems.length}
                  </div>
                  <span className="font-bold text-[15px]">Xem giỏ hàng</span>
               </div>
               <div className="px-6 py-4 bg-white/20 rounded-xl font-extrabold text-[15px]">
                  {new Intl.NumberFormat('vi-VN').format(cartTotal)}đ
               </div>
            </div>
          )}
        </div>
      )}
      
      {/* Bottom Sheet for Item Detail */}
      {selectedItem && (
        <ItemDetailSheet 
          item={selectedItem} 
          onClose={() => setSelectedItem(null)} 
          status={status}
        />
      )}
    </div>
  );
}

function ItemDetailSheet({ item, onClose, status }) {
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const optionGroups = Array.isArray(item.optionGroups) ? item.optionGroups : [];
  const [selectedByGroup, setSelectedByGroup] = useState(() => {
    const init = {};
    for (const g of optionGroups) {
      if (g.isRequired && g.selectionType === 'SINGLE' && g.values?.length > 0) {
        init[g.optionGroupId] = [g.values[0].optionValueId];
      } else {
        init[g.optionGroupId] = [];
      }
    }
    return init;
  });
  const addItem = useCartStore(state => state.addItem);

  const toggleOption = (group, valueId) => {
    setSelectedByGroup((prev) => {
      const cur = prev[group.optionGroupId] || [];
      if (group.selectionType === 'SINGLE') {
        if (cur.includes(valueId) && !group.isRequired) {
          return { ...prev, [group.optionGroupId]: [] };
        }
        return { ...prev, [group.optionGroupId]: [valueId] };
      }
      // MULTIPLE
      if (cur.includes(valueId)) {
        return { ...prev, [group.optionGroupId]: cur.filter((id) => id !== valueId) };
      }
      if (group.maxSelect && cur.length >= group.maxSelect) {
        toast.error(`Nhóm "${group.name}" chỉ được chọn tối đa ${group.maxSelect} tùy chọn.`);
        return prev;
      }
      return { ...prev, [group.optionGroupId]: [...cur, valueId] };
    });
  };

  const selectedOptions = [];
  let optionsTotalPrice = 0;
  for (const g of optionGroups) {
    const pickedIds = selectedByGroup[g.optionGroupId] || [];
    for (const v of g.values || []) {
      if (pickedIds.includes(v.optionValueId)) {
        const extra = parseFloat(v.extraPrice || 0);
        optionsTotalPrice += extra;
        selectedOptions.push({
          optionGroupId: g.optionGroupId,
          optionValueId: v.optionValueId,
          optionGroupName: g.name,
          optionValueName: v.name,
          extraPrice: extra,
        });
      }
    }
  }
  const basePrice = parseFloat(item.basePrice ?? item.finalPrice ?? 0);
  const finalUnitPrice = basePrice + optionsTotalPrice;

  const handleAdd = () => {
    if (status === 0) {
      toast.error('Bàn chưa được mở. Vui lòng đợi.');
      return;
    }
    for (const g of optionGroups) {
      const cnt = (selectedByGroup[g.optionGroupId] || []).length;
      const minReq = g.isRequired ? Math.max(1, g.minSelect || 0) : (g.minSelect || 0);
      if (cnt < minReq) {
        toast.error(`Vui lòng chọn ít nhất ${minReq} tùy chọn cho "${g.name}".`);
        return;
      }
    }
    const selectedOptionValueIds = selectedOptions.map((o) => o.optionValueId);
    const optionsText = selectedOptions
      .map((o) => `${o.optionValueName}${o.extraPrice > 0 ? ` (+${new Intl.NumberFormat('vi-VN').format(o.extraPrice)}đ)` : ''}`)
      .join(', ');

    addItem({
      ...item,
      basePrice,
      optionsTotalPrice,
      finalPrice: finalUnitPrice,
      selectedOptionValueIds,
      selectedOptions,
      optionsText,
      quantity,
      note,
    });
    toast.success(`Đã thêm ${item.name} vào giỏ`);
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[60] transition-opacity backdrop-blur-sm" onClick={onClose} />
      <div className="fixed bottom-0 left-0 right-0 mx-auto w-full max-w-md h-[85vh] bg-white rounded-t-3xl z-[70] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-300">
        
        {/* Drag handle */}
        <div className="w-full flex justify-center pt-3 pb-1">
          <div className="w-12 h-1.5 bg-gray-200 rounded-full"></div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6 pt-2">
          <div className="flex justify-between items-start mb-4">
            <h2 className="text-[24px] font-extrabold text-text-primary leading-tight pr-8">{item.name}</h2>
            <button onClick={onClose} className="w-8 h-8 flex shrink-0 items-center justify-center bg-bg-page rounded-full text-text-tertiary hover:bg-gray-200 hover:text-text-secondary transition-colors">
              <X size={18} />
            </button>
          </div>
          
          <p className="text-[20px] font-black text-primary mb-3">
            {new Intl.NumberFormat('vi-VN').format(finalUnitPrice)}đ
            {optionsTotalPrice > 0 && (
              <span className="text-[12px] font-semibold text-text-tertiary ml-2">
                (Gốc {new Intl.NumberFormat('vi-VN').format(basePrice)}đ + Tùy chọn {new Intl.NumberFormat('vi-VN').format(optionsTotalPrice)}đ)
              </span>
            )}
          </p>

          <p className="text-text-secondary text-[14px] leading-relaxed mb-6">
            {item.description || 'Món ăn đặc trưng của nhà hàng BBQ HUY BẢO'}
          </p>

          {optionGroups.length > 0 && (
            <div className="space-y-5 mb-6">
              {optionGroups.map((g) => {
                const picked = selectedByGroup[g.optionGroupId] || [];
                return (
                  <div key={g.optionGroupId} className="bg-bg-page p-4 rounded-2xl border border-border">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[13px] font-extrabold text-text-primary">{g.name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${g.isRequired ? 'bg-red-50 text-red-600' : 'bg-gray-200 text-gray-600'}`}>
                        {g.isRequired ? 'Bắt buộc' : (g.selectionType === 'SINGLE' ? 'Chọn 1' : `Tối đa ${g.maxSelect || 'nhiều'}`)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {(g.values || []).map((v) => {
                        const isPicked = picked.includes(v.optionValueId);
                        return (
                          <button
                            key={v.optionValueId}
                            type="button"
                            onClick={() => toggleOption(g, v.optionValueId)}
                            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-semibold transition-all ${
                              isPicked
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-white text-text-primary hover:bg-gray-50'
                            }`}
                          >
                            <span>{v.name}</span>
                            <span className="text-[12px] font-bold">
                              {v.extraPrice > 0 ? `+${new Intl.NumberFormat('vi-VN').format(v.extraPrice)}đ` : 'Miễn phí'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {item.isWeightBased && (
            <div className="bg-info/10 text-info p-4 rounded-2xl flex items-start gap-3 mb-6">
              <span className="font-bold shrink-0 mt-0.5">ℹ</span>
              <p className="text-[13px] leading-relaxed">Giá hiển thị là mức giá tham khảo. Trọng lượng thực tế sẽ được nhân viên cân và xác nhận sau khi gọi món.</p>
            </div>
          )}

          <div className="h-[1px] w-full bg-border mb-6"></div>

          <div className="mb-8">
            <span className="block text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-3">
              {item.isWeightBased ? 'SỐ LƯỢNG ƯỚC TÍNH (KG)' : 'SỐ LƯỢNG MÓN'}
            </span>
            {item.isWeightBased ? (
              <div className="flex items-center gap-4">
                <input 
                  type="number" 
                  step="0.1" 
                  min="0.1"
                  value={quantity} 
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-24 text-center font-bold text-[24px] text-text-primary border-b-2 border-primary focus:outline-none bg-transparent"
                />
                <span className="text-[18px] font-medium text-text-secondary">kg</span>
              </div>
            ) : (
              <div className="flex items-center gap-6">
                <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-12 h-12 flex items-center justify-center bg-bg-page border border-border rounded-2xl shadow-sm text-text-secondary hover:bg-gray-100 active:scale-95 transition-all">
                  <Minus size={20} />
                </button>
                <span className="w-12 text-center font-bold text-[24px] text-text-primary">{quantity}</span>
                <button onClick={() => setQuantity(quantity + 1)} className="w-12 h-12 flex items-center justify-center bg-primary-subtle text-primary rounded-2xl shadow-sm hover:bg-primary/20 active:scale-95 transition-all">
                  <Plus size={20} />
                </button>
              </div>
            )}
          </div>

          <div className="mb-6">
            <span className="block text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-3">GHI CHÚ (NẾU CÓ)</span>
            <textarea 
              className="w-full p-4 bg-bg-page border border-border rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/20 font-medium transition-all"
              rows="3"
              placeholder="Ví dụ: Không hành, ít cay..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        {/* Sticky Add Button */}
        <div className="p-6 bg-white border-t border-border">
          <button 
            onClick={handleAdd}
            disabled={status === 0}
            className="w-full py-4 bg-primary text-white font-bold rounded-xl active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-primary/30 flex items-center justify-center gap-2"
          >
            {status === 0 ? 'Chưa mở bàn' : (
              <>
                <ShoppingCart size={18} />
                Thêm vào giỏ - {new Intl.NumberFormat('vi-VN').format(finalUnitPrice * quantity)}đ
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
}
