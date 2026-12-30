import React from 'react';
import { RESOURCE_META, type CatanCard } from './types';

interface ResourceIconProps {
  resource: CatanCard;
  size?: number;
  className?: string;
}

/** Crisp illustrated resource & commodity glyph for cards, build costs, trade modals, and pickers. */
export const ResourceIcon: React.FC<ResourceIconProps> = ({
  resource,
  size = 20,
  className = '',
}) => {
  const title = RESOURCE_META[resource].label;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <ResourceIconPaths resource={resource} />
    </svg>
  );
};

/** Reusable SVG vector shapes in a 0..24 coordinate box (also usable inside CatanBoard harbor badges). */
export const ResourceIconPaths: React.FC<{ resource: CatanCard }> = ({ resource }) => {
  switch (resource) {
    case 'brick':
      return (
        <g>
          {/* Warm clay brick stack */}
          <rect x="2.5" y="13" width="9" height="5.5" rx="1.2" fill="#B84724" stroke="#5E200D" strokeWidth="1.2" />
          <rect x="12.5" y="13" width="9" height="5.5" rx="1.2" fill="#C95632" stroke="#5E200D" strokeWidth="1.2" />
          <rect x="7.5" y="6.5" width="9" height="5.8" rx="1.2" fill="#DC6940" stroke="#5E200D" strokeWidth="1.2" />
          <line x1="9" y1="8.3" x2="15" y2="8.3" stroke="#F4AC88" strokeWidth="1.1" strokeLinecap="round" />
          <line x1="4" y1="14.8" x2="9.5" y2="14.8" stroke="#E58B65" strokeWidth="1" strokeLinecap="round" />
        </g>
      );
    case 'lumber':
      return (
        <g>
          {/* Layered pine tree & trunk */}
          <rect x="10.2" y="16.5" width="3.6" height="5" rx="0.8" fill="#633D22" stroke="#36200F" strokeWidth="1" />
          <polygon points="12,9.5 4.2,18 19.8,18" fill="#21612B" stroke="#123818" strokeWidth="1.1" strokeLinejoin="round" />
          <polygon points="12,3.5 6.2,11.5 17.8,11.5" fill="#2E7D38" stroke="#123818" strokeWidth="1.1" strokeLinejoin="round" />
          <polygon points="12,4.8 9.2,9.5 12,9.5" fill="#5CB364" opacity="0.55" />
        </g>
      );
    case 'ore':
      return (
        <g>
          {/* Faceted ironstone mountain rock */}
          <polygon points="12,3 20.5,11 17.5,20 6.5,20 3.5,11" fill="#7D798C" stroke="#2F2C38" strokeWidth="1.2" strokeLinejoin="round" />
          <polygon points="12,3 17,11.5 12,20 6.5,20 3.5,11" fill="#9D98AE" opacity="0.7" />
          <polygon points="12,3 20.5,11 17,11.5" fill="#595566" />
          <polygon points="12,3 8.8,8.5 12,10.2 14.8,8.2" fill="#E3E1EB" opacity="0.8" />
        </g>
      );
    case 'grain':
      return (
        <g>
          {/* Golden wheat sheaf */}
          <path d="M 12 21 L 12 4" stroke="#8C5F0B" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="9" cy="7.5" rx="2.3" ry="1.4" transform="rotate(-35 9 7.5)" fill="#F5C52B" stroke="#8C5F0B" strokeWidth="0.9" />
          <ellipse cx="15" cy="7.5" rx="2.3" ry="1.4" transform="rotate(35 15 7.5)" fill="#E6AE1A" stroke="#8C5F0B" strokeWidth="0.9" />
          <ellipse cx="8.5" cy="11.5" rx="2.6" ry="1.5" transform="rotate(-35 8.5 11.5)" fill="#F5C52B" stroke="#8C5F0B" strokeWidth="0.9" />
          <ellipse cx="15.5" cy="11.5" rx="2.6" ry="1.5" transform="rotate(35 15.5 11.5)" fill="#E6AE1A" stroke="#8C5F0B" strokeWidth="0.9" />
          <ellipse cx="9" cy="15.5" rx="2.4" ry="1.4" transform="rotate(-35 9 15.5)" fill="#F5C52B" stroke="#8C5F0B" strokeWidth="0.9" />
          <ellipse cx="15" cy="15.5" rx="2.4" ry="1.4" transform="rotate(35 15 15.5)" fill="#E6AE1A" stroke="#8C5F0B" strokeWidth="0.9" />
          <ellipse cx="12" cy="4.2" rx="1.6" ry="2.2" fill="#FBE06B" stroke="#8C5F0B" strokeWidth="0.9" />
        </g>
      );
    case 'wool':
      return (
        <g>
          {/* Fluffy white sheep silhouette */}
          <path d="M 8 16.5 L 8 20 M 14.5 16.5 L 14.5 20" stroke="#3B352D" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="8" cy="12" r="4.2" fill="#FAF8F2" stroke="#9E9480" strokeWidth="1" />
          <circle cx="12" cy="9.8" r="4.5" fill="#FFFFFF" stroke="#9E9480" strokeWidth="1" />
          <circle cx="15.2" cy="12.5" r="4" fill="#FAF8F2" stroke="#9E9480" strokeWidth="1" />
          <ellipse cx="11.8" cy="13.8" rx="6.2" ry="3.8" fill="#FFFFFF" />
          <ellipse cx="18.2" cy="10.8" rx="2.8" ry="2.3" fill="#3B352D" />
          <circle cx="19" cy="10.2" r="0.55" fill="#FFFFFF" />
        </g>
      );
    case 'cloth':
      return (
        <g>
          {/* Folded golden bolt of cloth */}
          <path d="M 3 15 L 10 8 L 21 8 L 14 15 Z" fill="#F5C52B" stroke="#78350F" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M 3 15 L 14 15 L 14 19 L 3 19 Z" fill="#D99B16" stroke="#78350F" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M 14 15 L 21 8 L 21 12 L 14 19 Z" fill="#B47A0E" stroke="#78350F" strokeWidth="1.1" strokeLinejoin="round" />
          <line x1="7" y1="12.5" x2="17" y2="12.5" stroke="#FEF3C7" strokeWidth="1" opacity="0.8" />
        </g>
      );
    case 'paper':
      return (
        <g>
          {/* Cream rolled parchment scroll with green wax ribbon */}
          <rect x="4" y="4.5" width="14" height="15.5" rx="2" fill="#ECFDF5" stroke="#065F46" strokeWidth="1.2" />
          <path d="M 16 4.5 L 20 8.5 L 16 8.5 Z" fill="#A7F3D0" stroke="#065F46" strokeWidth="1" strokeLinejoin="round" />
          <line x1="7" y1="9" x2="14" y2="9" stroke="#10B981" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="7" y1="12.5" x2="15" y2="12.5" stroke="#10B981" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="7" y1="16" x2="12.5" y2="16" stroke="#10B981" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      );
    case 'coin':
      return (
        <g>
          {/* Stacked silver/slate coins */}
          <ellipse cx="10" cy="15.5" rx="6.5" ry="3.2" fill="#64748B" stroke="#1E293B" strokeWidth="1.1" />
          <ellipse cx="10" cy="12.5" rx="6.5" ry="3.2" fill="#94A3B8" stroke="#1E293B" strokeWidth="1.1" />
          <ellipse cx="14.5" cy="10" rx="5.8" ry="3.4" fill="#CBD5E1" stroke="#1E293B" strokeWidth="1.1" />
          <ellipse cx="14.5" cy="9.8" rx="3.4" ry="1.8" fill="#E2E8F0" stroke="#475569" strokeWidth="0.7" />
        </g>
      );
  }
};
