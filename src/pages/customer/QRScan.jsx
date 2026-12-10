import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSessionStore } from '../../store/sessionStore';
import apiClient from '../../api/client';
import { useCartStore } from '../../store/cartStore';
import { toast } from 'sonner';
import { QrCode } from 'lucide-react';

export default function QRScan() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || searchParams.get('qr') || searchParams.get('code');

  const [qrCode, setQrCode] = useState(tokenFromUrl || 'table_qr_1');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);
  const clearCart = useCartStore((state) => state.clearCart);

  const { data: tablesData } = useQuery({
    queryKey: ['tables-public'],
    queryFn: () => apiClient.get('/tables').then((res) => res.data || res),
    enabled: !tokenFromUrl,
  });
  const tables = Array.isArray(tablesData) ? tablesData : [];

  useEffect(() => {
    if (tables.length > 0 && !tokenFromUrl) {
      setQrCode(tables[0].QRCode || 'table_qr_1');
    }
  }, [tables, tokenFromUrl]);

  const executeScan = async (codeToUse) => {
    setIsLoading(true);
    try {
      const res = await apiClient.post('/sessions/qr-scan', {
        qrCode: codeToUse,
      });
      const {
        sessionId,
        sessionToken,
        joinCode,
        status,
        expiresAt,
        table,
        requiresJoinCode,
        participantCount,
        hostName,
      } = res.data.data || res.data;

      clearCart();

      setSession({
        sessionId,
        sessionToken: sessionToken || null,
        joinCode: joinCode || null,
        status,
        expiresAt: expiresAt || null,
        table,
        restaurantId: 1,
        requiresJoinCode: Boolean(requiresJoinCode),
        participantCount: participantCount || 0,
        hostName: hostName || null,
        participantId: null,
        guestName: null,
        isHost: !requiresJoinCode,
      });

      toast.success(`Đã nhận diện Bàn ${table?.tableName || ''}!`);
      navigate('/customer/join');
    } catch (err) {
      toast.error(err.message || 'Lỗi quét QR');
    } finally {
      setIsLoading(false);
    }
  };

  const scannedTokenRef = React.useRef(null);
  useEffect(() => {
    if (tokenFromUrl && scannedTokenRef.current !== tokenFromUrl) {
      scannedTokenRef.current = tokenFromUrl;
      executeScan(tokenFromUrl);
    }
  }, [tokenFromUrl]);

  const handleScan = (e) => {
    e.preventDefault();
    executeScan(qrCode);
  };

  return (
    <div className="flex flex-col min-h-screen bg-bg-page relative p-6 justify-center items-center">
      <div className="w-full max-w-[400px] bg-white rounded-3xl shadow-xl p-8 border border-border">
        <div className="w-16 h-16 bg-primary-subtle text-primary rounded-2xl flex items-center justify-center mb-6 mx-auto">
          <QrCode size={32} />
        </div>

        <h2 className="text-[24px] font-extrabold text-text-primary text-center tracking-tight mb-2">
          {tokenFromUrl ? 'Đang nhận diện bàn...' : 'Quét Mã QR Tại Bàn'}
        </h2>
        <p className="text-[13px] text-text-secondary text-center mb-8 leading-relaxed">
          {tokenFromUrl
            ? 'Vui lòng chờ trong giây lát, hệ thống đang kết nối vào bàn của bạn...'
            : 'Vui lòng mở Camera điện thoại quét mã QR đặt tại bàn ăn hoặc chọn bàn bên dưới để bắt đầu gọi món.'}
        </p>

        {!tokenFromUrl && (
          <form onSubmit={handleScan} className="space-y-5">
            <div>
              <label className="block text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-2">
                Chọn bàn ăn tại BBQ HUY BẢO
              </label>
              <select
                value={qrCode}
                onChange={(e) => setQrCode(e.target.value)}
                className="w-full p-4 border border-border rounded-xl bg-bg-page focus:outline-none focus:ring-2 focus:ring-primary/20 text-[14px] font-medium"
              >
                {tables.length > 0 ? (
                  tables.map((t) => (
                    <option key={t.TableID} value={t.QRCode || `table_qr_${t.TableID}`}>
                      {t.Name} ({t.AreaName}{t.RoomName ? ` - ${t.RoomName}` : ''})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="table_qr_1">Bàn 01 (Khu vực thường)</option>
                    <option value="table_qr_2">Bàn 02 (Khu vực thường)</option>
                    <option value="table_qr_3">Bàn VIP 01 (Phòng VIP)</option>
                  </>
                )}
              </select>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-primary hover:bg-primary-hover text-white font-bold py-4 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-md shadow-primary/30"
              >
                {isLoading ? <span className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full" /> : 'Vào bàn gọi món'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
