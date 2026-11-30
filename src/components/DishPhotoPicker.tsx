import { useId, useRef, useState } from 'react';
import { ImagePlus, Link2, Upload, X } from 'lucide-react';
import { DISH_PRESET_IMAGES, compressDishImageFile } from '../utils/imageUpload';
import { DishImage } from './DishImage';

interface DishPhotoPickerProps {
  value: string;
  onChange: (nextUrl: string) => void;
  onError?: (msg: string) => void;
  dishName?: string;
  compact?: boolean;
}

export function DishPhotoPicker({
  value,
  onChange,
  onError,
  dishName = 'Dish Preview',
  compact = false,
}: DishPhotoPickerProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessing(true);
    try {
      const dataUrl = await compressDishImageFile(file);
      onChange(dataUrl);
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : 'Failed to load image');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#223C31] bg-[#0F2019] shrink-0">
          {value ? (
            <>
              <DishImage src={value} alt={dishName} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onChange('')}
                aria-label="Clear dish photo"
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#0D1B16]/85 text-[#F4F2EC] hover:text-rose-300 flex items-center justify-center border border-white/20"
              >
                <X className="w-3 h-3" />
              </button>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[#7C9487] text-[10px] gap-0.5">
              <ImagePlus className="w-4 h-4 text-[#D4A34F]" />
              <span>Photo</span>
            </div>
          )}
        </div>

        <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <div className="sm:col-span-8 relative">
            <label htmlFor={inputId} className="sr-only">
              Dish Photo URL
            </label>
            <Link2 className="w-3.5 h-3.5 text-[#7C9487] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={inputId}
              type="text"
              value={value.startsWith('data:image/') ? '' : value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={
                value.startsWith('data:image/')
                  ? 'Uploaded photo attached (or paste new URL)'
                  : 'Paste image URL (https://...) or upload a photo'
              }
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] pl-8 pr-3 py-2 text-xs text-[#F4F2EC] placeholder:text-[#7C9487]"
            />
          </div>

          <div className="sm:col-span-4 flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 px-3 rounded-xl border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#E8EFEA] hover:text-[#D4A34F] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {processing ? 'Processing...' : 'Upload Photo'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[#7C9487] mr-1">
          {compact ? 'Quick Picks:' : 'Or pick a studio dish photo:'}
        </span>
        {DISH_PRESET_IMAGES.map((preset) => {
          const active = value === preset.url;
          return (
            <button
              key={preset.url}
              type="button"
              onClick={() => onChange(preset.url)}
              className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                active
                  ? 'border-[#D4A34F] bg-[#D4A34F]/15 text-[#F6DFB2] font-semibold'
                  : 'border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:border-[#345949] hover:text-[#F4F2EC]'
              }`}
            >
              <img src={preset.url} alt="" className="w-4 h-4 rounded object-cover" />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
