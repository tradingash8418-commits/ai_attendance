import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

interface StatusCardProps {
  title: string;
  statusText: string;
  isOk: boolean;
  description: string;
}

export const StatusCard: React.FC<StatusCardProps> = ({
  title,
  statusText,
  isOk,
  description,
}) => {
  return (
      <div className="p-5 rounded-lg bg-white border border-[#e3e8ee] flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[13px] font-medium text-[#4f566b]">{title}</h3>
            <p className="text-lg font-semibold text-[#1a1f36] mt-0.5">{statusText}</p>
          </div>
          <div>
            {isOk ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
            <AlertCircle className="w-5 h-5 text-amber-600" />
            )}
          </div>
        </div>
        <p className="text-[12.5px] text-[#697386] border-t border-[#e3e8ee] pt-3">{description}</p>
      </div>
      );
};
