import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import apiClient from '../api/client';

/**
 * Logo thương hiệu nhà hàng BBQ HUY BẢO.
 * Tự động hiển thị Logo tùy chỉnh từ Cấu hình nhà hàng (hoặc `src` truyền trực tiếp).
 * Nếu chưa cấu hình Logo hoặc ảnh lỗi, hiển thị biểu tượng Lẩu Nướng mặc định.
 */
export default function BrandLogo({ size = 36, variant = 'default', src, className = '' }) {
  const [imgError, setImgError] = useState(false);

  const { data: brand } = useQuery({
    queryKey: ['restaurant-brand'],
    queryFn: () => apiClient.get('/restaurant/public-brand').then((res) => res.data),
    staleTime: 60000,
    enabled: src === undefined,
  });

  const resolvedSrc = src !== undefined ? src : brand?.Logo;

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  const isInverse = variant === 'inverse';
  const isSubtle = variant === 'subtle';
  const hasValidImage = Boolean(resolvedSrc && String(resolvedSrc).trim() && !imgError);

  return (
    <div
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded-xl shrink-0 shadow-xs overflow-hidden ${
        hasValidImage
          ? 'bg-white border border-gray-200/70'
          : isInverse
            ? 'bg-white'
            : isSubtle
              ? 'bg-orange-50 border border-orange-200/70'
              : 'bg-gradient-to-br from-orange-500 via-orange-600 to-red-600'
      } ${className}`}
    >
      {hasValidImage ? (
        <img
          src={resolvedSrc}
          alt={brand?.Name || 'BBQ HUY BẢO'}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          fill="none"
          className="w-[78%] h-[78%]"
          aria-label="BBQ HUY BẢO"
        >
          <path
            d="M33.2 10.5c.7 5.5-2.5 8.1-4.7 10.8-1.9 2.2-2.9 4.7-2.2 7.3.7 3 3.4 5.2 6.6 5.2 3.9 0 7.1-3.1 7.1-7.1 0-2.9-1.4-5.4-3.3-7.4-.4-.4-.9-.1-.9.4.1 1.9-.8 3.3-2.1 4 .8-3.6.9-8.3-.5-13.2Z"
            fill={isInverse || isSubtle ? '#EA580C' : '#FEF08A'}
          />
          <path
            d="M15 39.5h34c0 7.6-6.8 13.5-17 13.5S15 47.1 15 39.5Z"
            fill={isInverse || isSubtle ? '#EA580C' : '#FFFFFF'}
            fillOpacity={isInverse || isSubtle ? '0.92' : '0.96'}
          />
          <path
            d="M12.5 37h39"
            stroke={isInverse || isSubtle ? '#F97316' : '#FEF08A'}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M23 55.5h18"
            stroke={isInverse || isSubtle ? '#EA580C' : '#FFFFFF'}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeOpacity="0.9"
          />
        </svg>
      )}
    </div>
  );
}
