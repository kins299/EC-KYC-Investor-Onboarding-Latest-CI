import React from 'react';

export const Logo = ({ className = "w-12 h-12" }: { className?: string }) => {
  return (
    <svg 
      viewBox="0 0 100 100" 
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Detailed Tree Canopy - Stylized Branching */}
      <g fill="#DEAC33">
        {/* Trunk & Main Braches */}
        <path d="M48 85 L52 85 L52 70 Q52 65 58 60 L62 58 L58 59 Q52 62 50 68 Q48 62 42 59 L38 58 L42 60 Q48 65 48 70 Z" />
        
        {/* Main Leaf Clusters */}
        <circle cx="50" cy="30" r="10" />
        <circle cx="35" cy="45" r="8" />
        <circle cx="65" cy="45" r="8" />
        <circle cx="25" cy="60" r="7" />
        <circle cx="75" cy="60" r="7" />
        <circle cx="40" cy="22" r="6" />
        <circle cx="60" cy="22" r="6" />
        
        {/* Accent Leaves for "Branchy" look */}
        <circle cx="50" cy="15" r="4" />
        <circle cx="20" cy="50" r="4" />
        <circle cx="80" cy="50" r="4" />
        <circle cx="15" cy="65" r="3" />
        <circle cx="85" cy="65" r="3" />
        <circle cx="30" cy="35" r="5" />
        <circle cx="70" cy="35" r="5" />
        
        {/* Soil Base */}
        <path d="M15 85 Q50 82 85 85 L85 92 Q50 89 15 92 Z" />
      </g>
    </svg>
  );
};

export const LogoWithText = ({ className = "" }: { className?: string }) => {
  return (
    <div className={`flex flex-col items-center ${className}`}>
      <Logo className="w-16 h-16" />
      <div className="mt-1 text-center">
        <div className="text-[#DEAC33] font-black text-xs tracking-tighter uppercase leading-none">Enlighten</div>
        <div className="text-[#DEAC33] font-black text-xs tracking-tighter uppercase leading-none">Capital</div>
      </div>
    </div>
  );
};
