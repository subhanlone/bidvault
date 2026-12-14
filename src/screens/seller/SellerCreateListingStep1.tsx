import { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ClipboardList, Camera, ChevronDown, Upload, Loader2, X, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/auth';
import { useListing } from '../../context/listing';
import { useToast } from '../../context/toast';
import { api, ApiError } from '../../services/api';
import { SellerNavbar, Button, Input, Textarea } from '../../components/ui';
import StepProgress from '../../components/ui/StepProgress';
import type { ItemCondition } from '../../types/api';
import type { ListingCategory } from '../../types';
import { getCategoryFields, validateCategoryFields } from '../../config/categoryFields';
import { useSellerLimits } from '../../queries/sellerItems';
import LimitNotice from '../../components/seller/LimitNotice';
import { itemsFull } from '../../utils/sellerLimits';
import { useSellerKyc } from '../../queries/kyc';
import KycRequiredBanner from '../../components/seller/KycRequiredBanner';
import { kycBlocksListing } from '../../utils/kyc';

// Kept as a literal-typed array (not Object.keys(CATEGORY_FIELDS)) so a category typo fails the
// build instead of rendering an <option> the server would reject.
const CATEGORIES: ListingCategory[] = [
  'Electronics & Gadgets', 'Vehicles', 'Clothing & Fashion',
  'Books & Education', 'Home & Furniture', 'Sports & Fitness', 'Art & Collectibles',
];
const CONDITIONS: { value: ItemCondition; label: string }[] = [
  { value: 'NEW',      label: 'New'      },
  { value: 'LIKE_NEW', label: 'Like New' },
  { value: 'USED',     label: 'Used'     },
];
// A courtesy check, not a control: it saves the user a doomed upload and spares a token from
// the signature route's hourly budget. Cloudinary's Upload API has no per-request size cap, so
// nothing server-side enforces this and the backend deliberately does not publish it as policy.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// Derived, not retyped, so the hint under the dropzone always states the limit that is enforced.
const MAX_IMAGE_LABEL = `${MAX_IMAGE_BYTES / (1024 * 1024)} MB`;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function ListingStepperHeader() {
  const { user, logout } = useAuth();
  return (
    <SellerNavbar
      userName={user?.name}
      onLogout={logout}
      links={[
        { label: 'Dashboard',      to: '/seller/dashboard'            },
        { label: 'Create Listing', to: '/seller/create-listing/step-1' },
      ]}
    />
  );
}

type UploadState = 'idle' | 'uploading' | 'done' | 'error';

export default function SellerCreateListingStep1() {
  const navigate = useNavigate();
  const { draft, updateDraft } = useListing();
  // B5: checked when the wizard opens, so a seller at the item limit learns it before the form.
  const { data: limits } = useSellerLimits();
  // Seller KYC: listing waits for an approved identity check. The server's 403 `kyc-required` on
  // the photo upload shows the same banner, in case the status was not loaded or changed since.
  const kyc = useSellerKyc();
  const [kycRefused, setKycRefused] = useState(false);
  const kycNeeded = kycRefused || kycBlocksListing(kyc.data);
  const atItemLimit = itemsFull(limits);
  const { showToast } = useToast();
  const [titleError, setTitleError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [conditionError, setConditionError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [attributeErrors, setAttributeErrors] = useState<Record<string, string>>({});
  const [uploadState, setUploadState] = useState<UploadState>(draft.imageUrl ? 'done' : 'idle');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; // allow re-selecting the same file

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      showToast({ type: 'error', title: 'Invalid File', message: 'Please select an image file (JPG, PNG, WebP).' });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast({ type: 'error', title: 'File Too Large', message: `Image must be ${MAX_IMAGE_LABEL} or smaller.` });
      return;
    }

    setUploadState('uploading');
    try {
      const sig = await api.post('/listings/upload-signature');

      const formData = new FormData();
      formData.append('file', file);
      formData.append('signature', sig.signature);
      formData.append('timestamp', String(sig.timestamp));
      formData.append('api_key', sig.apiKey);
      formData.append('folder', sig.folder);
      formData.append('format', sig.format);
      formData.append('public_id', sig.publicId);
      // Only what the backend signed, and nothing else: Cloudinary rebuilds the signature from the
      // parameters it recognises, so an extra field (such as `max_file_size`, which is not an
      // Upload API parameter) makes every upload 401.
      formData.append('allowed_formats', sig.allowedFormats);

      const resp = await fetch(
        `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
        { method: 'POST', body: formData },
      );
      if (!resp.ok) throw new Error('upload failed');

      const data = await resp.json() as { secure_url: string };
      updateDraft({ imageUrl: data.secure_url });
      setUploadState('done');
    } catch (err) {
      setUploadState('error');
      if (err instanceof ApiError && err.code === 'kyc-required') {
        setKycRefused(true);
        void kyc.refetch();
        return;
      }
      showToast({ type: 'error', title: 'Upload Failed', message: 'Could not upload image. Please try again.' });
    }
  };

  const handleRemoveImage = () => {
    updateDraft({ imageUrl: '' });
    setUploadState('idle');
  };

  const handleNext = () => {
    setTitleError('');
    setCategoryError('');
    setConditionError('');
    setDescriptionError('');

    let invalidCount = 0;

    const title = draft.title.trim();
    if (!title) { setTitleError('Item title is required'); invalidCount += 1; }
    else if (title.length < 3) { setTitleError('Title must be at least 3 characters'); invalidCount += 1; }
    else if (title.length > 150) { setTitleError('Title must be under 150 characters'); invalidCount += 1; }

    if (!draft.category) { setCategoryError('Category is required'); invalidCount += 1; }
    if (!draft.condition) { setConditionError('Condition is required'); invalidCount += 1; }

    const description = draft.description.trim();
    if (!description) { setDescriptionError('Description is required'); invalidCount += 1; }
    else if (description.length < 10) { setDescriptionError('Description must be at least 10 characters'); invalidCount += 1; }
    else if (description.length > 5000) { setDescriptionError('Description must be under 5000 characters'); invalidCount += 1; }

    const attrErrors = draft.category ? validateCategoryFields(draft.category, draft.attributes) : {};
    setAttributeErrors(attrErrors);
    invalidCount += Object.keys(attrErrors).length;

    if (invalidCount > 1) {
      showToast({ type: 'error', title: 'Missing Fields', message: 'Please fill in the highlighted fields.' });
    }
    if (invalidCount > 0) return;
    navigate('/seller/create-listing/step-2');
  };

  return (
    <div className="min-h-screen bg-bg">
      <ListingStepperHeader />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <div className="mb-5">
          <h1 className="text-xl font-extrabold text-navy">Create New Auction Listing</h1>
          <p className="text-sm text-muted">
            Fill in the details to list your item for auction. Check{' '}
            <Link to="/rules" className="font-semibold text-primary hover:underline">What you may not sell</Link> first.
          </p>
        </div>

        {kycNeeded && <KycRequiredBanner status={kyc.data} />}
        <LimitNotice limits={limits} />

        <StepProgress
          steps={[
            { label: 'Item Details' },
            { label: 'Auction Setup' },
            { label: 'Review & Submit' },
          ]}
          currentStep={1}
        />

        <div className="flex flex-col md:grid md:grid-cols-[1fr_300px] gap-5">
          {/* Item info */}
          <div className="bg-surface border border-border-light rounded-md p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-md bg-primary-surface flex items-center justify-center flex-shrink-0">
                <ClipboardList size={18} strokeWidth={1.8} className="text-primary" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-navy">Item Information</h2>
                <p className="text-xs text-muted">Basic details about your item</p>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <Input
                label="Item title"
                placeholder="Enter a clear, descriptive title for your item"
                maxLength={150}
                value={draft.title}
                onChange={e => {
                  updateDraft({ title: e.target.value });
                  setTitleError('');
                }}
                error={titleError}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="listing-category" className="text-xs font-bold text-secondary">Category <span className="text-primary">*</span></label>
                  <div className="relative">
                    <select
                      id="listing-category"
                      aria-required="true"
                      aria-invalid={!!categoryError}
                      aria-describedby={categoryError ? 'listing-category-error' : undefined}
                      className={`bg-surface border h-10 px-3 pr-9 rounded-lg text-sm text-secondary w-full outline-none focus-visible:ring-2 focus-visible:ring-primary transition-shadow appearance-none cursor-pointer ${categoryError ? 'border-error' : 'border-border'}`}
                      value={draft.category}
                      onChange={e => {
                        // The DOM event value is always a plain string; safe to narrow because
                        // every rendered <option> below comes from the CATEGORIES array above.
                        updateDraft({ category: e.target.value as ListingCategory | '', attributes: {} });
                        setCategoryError('');
                        setAttributeErrors({});
                      }}
                    >
                      <option value="">Select category</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <ChevronDown size={16} aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-placeholder" />
                  </div>
                  {categoryError && <p id="listing-category-error" className="text-[12px] text-primary" role="alert">{categoryError}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <span id="condition-label" className="text-xs font-bold text-secondary">Condition <span className="text-primary">*</span></span>
                  <div role="group" aria-labelledby="condition-label" className="flex gap-2">
                    {CONDITIONS.map(c => (
                      <button
                        key={c.value}
                        type="button"
                        aria-pressed={draft.condition === c.value}
                        onClick={() => {
                          updateDraft({ condition: c.value });
                          setConditionError('');
                        }}
                        className={`flex-1 h-10 rounded-lg font-semibold text-xs border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                          draft.condition === c.value
                            ? 'bg-primary text-white border-primary'
                            : 'bg-surface border-border text-body hover:border-primary'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  {conditionError && <p className="text-[12px] text-primary" role="alert">{conditionError}</p>}
                </div>
              </div>

              {draft.category && getCategoryFields(draft.category).length > 0 && (
                <div className="flex flex-col gap-4 pt-3 border-t border-border-light">
                  <p className="text-xs font-bold text-secondary">Category Details</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {getCategoryFields(draft.category).map(field => {
                      const rawValue = draft.attributes[field.key];
                      const error = attributeErrors[field.key];
                      const setValue = (v: string | number) => {
                        updateDraft({ attributes: { ...draft.attributes, [field.key]: v } });
                        if (error) {
                          setAttributeErrors(prev => {
                            const next = { ...prev };
                            delete next[field.key];
                            return next;
                          });
                        }
                      };

                      if (field.type === 'select') {
                        return (
                          <div key={field.key} className="flex flex-col gap-1.5">
                            <label htmlFor={`attr-${field.key}`} className="text-xs font-bold text-secondary">
                              {field.label} {field.required && <span className="text-primary">*</span>}
                            </label>
                            <div className="relative">
                              <select
                                id={`attr-${field.key}`}
                                aria-required={field.required ? 'true' : undefined}
                                aria-invalid={!!error}
                                aria-describedby={error ? `attr-${field.key}-error` : undefined}
                                className={`bg-surface border h-10 px-3 pr-9 rounded-lg text-sm text-secondary w-full outline-none focus-visible:ring-2 focus-visible:ring-primary transition-shadow appearance-none cursor-pointer ${error ? 'border-error' : 'border-border'}`}
                                value={rawValue === undefined ? '' : String(rawValue)}
                                onChange={e => setValue(e.target.value)}
                              >
                                <option value="">Select {field.label.toLowerCase()}</option>
                                {field.options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                              </select>
                              <ChevronDown size={16} aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-placeholder" />
                            </div>
                            {error && <p id={`attr-${field.key}-error`} className="text-[12px] text-primary" role="alert">{error}</p>}
                          </div>
                        );
                      }

                      if (field.type === 'textarea') {
                        return (
                          <div key={field.key} className="sm:col-span-2">
                            <Textarea
                              label={field.label}
                              required={field.required}
                              value={rawValue === undefined ? '' : String(rawValue)}
                              maxLength={field.max}
                              onChange={e => setValue(e.target.value)}
                              error={error}
                              rows={3}
                            />
                          </div>
                        );
                      }

                      return (
                        <Input
                          key={field.key}
                          label={field.label}
                          required={field.required}
                          type={field.type === 'number' ? 'number' : 'text'}
                          min={field.min}
                          max={field.max}
                          maxLength={field.type === 'text' ? field.max : undefined}
                          placeholder={field.placeholder}
                          value={rawValue === undefined ? '' : String(rawValue)}
                          onChange={e => setValue(
                            field.type === 'number'
                              ? (e.target.value === '' ? '' : Number(e.target.value))
                              : e.target.value,
                          )}
                          error={error}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <Textarea
                label="Item description"
                placeholder="Describe your item in detail — condition, specs, accessories included, etc."
                maxLength={5000}
                value={draft.description}
                onChange={e => {
                  updateDraft({ description: e.target.value });
                  setDescriptionError('');
                }}
                error={descriptionError}
                rows={5}
                required
              />
            </div>
          </div>

          {/* Image Upload */}
          <div className="bg-surface border border-border-light rounded-md p-4 sm:p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-md bg-primary-surface flex items-center justify-center flex-shrink-0">
                <Camera size={18} strokeWidth={1.8} className="text-primary" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-navy">Item Image</h2>
                <p className="text-xs text-muted">Upload a photo of your item (optional)</p>
              </div>
            </div>

            {/* Hidden file input: the "Upload" button below opens it. display:none (not sr-only) so it is
                not a second, unnamed stop in the tab order. */}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {uploadState === 'idle' && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full border-2 border-dashed border-border rounded-md p-6 flex flex-col items-center gap-2 hover:border-primary hover:bg-primary-surface/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Upload size={22} strokeWidth={1.5} className="text-placeholder" />
                <p className="text-sm font-semibold text-secondary">Click to upload an image</p>
                <p className="text-xs text-placeholder">JPG, PNG, WebP · Max {MAX_IMAGE_LABEL}</p>
              </button>
            )}

            {uploadState === 'uploading' && (
              <div className="w-full border-2 border-dashed border-primary/40 rounded-md p-6 flex flex-col items-center gap-2">
                <Loader2 size={22} className="text-primary animate-spin" />
                <p className="text-sm font-semibold text-primary">Uploading to Cloudinary…</p>
              </div>
            )}

            {uploadState === 'done' && draft.imageUrl && (
              <div>
                <div className="rounded-md overflow-hidden bg-navy h-44 relative">
                  <img
                    src={draft.imageUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-2 right-2 bg-[rgba(0,0,0,0.55)] hover:bg-[rgba(0,0,0,0.75)] rounded-full p-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    aria-label="Remove image"
                  >
                    <X size={14} className="text-white" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="mt-2 flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <RefreshCw size={11} /> Change image
                </button>
              </div>
            )}

            {uploadState === 'error' && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full border-2 border-dashed border-error rounded-md p-6 flex flex-col items-center gap-2 hover:bg-error-bg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
              >
                <Upload size={22} strokeWidth={1.5} className="text-error" />
                <p className="text-sm font-semibold text-error">Upload failed — click to retry</p>
                <p className="text-xs text-placeholder">JPG, PNG, WebP · Max {MAX_IMAGE_LABEL}</p>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 mt-5">
          <Link to="/seller/dashboard">
            <Button variant="outline" fullWidth>Cancel</Button>
          </Link>
          <Button variant="primary" onClick={handleNext} disabled={atItemLimit}>
            Next
          </Button>
        </div>
      </main>
    </div>
  );
}
