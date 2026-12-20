import { useEffect, useState } from 'react';
import { portalApi } from '../../api/portal';
import type { PortalCategory, PortalCustomField, PortalPurchaseProvider, PortalTag, PortalVerification } from '../../api/types';
import { FilePicker } from '../../components/FilePicker';
import { Alert, Button, Checkbox, Flex, Form, Input, Modal, Select, Typography } from 'antd';
import { RichTextEditor } from '../../../shared/editor/RichTextEditor';
import { getConfig } from '../../core/config';
import { Preloader } from '../../../shared/components/Preloader';

interface NewTicketModalProps {
  navigate: (path: string) => void;
  close: () => void;
}

export function NewTicketModal({ navigate, close }: NewTicketModalProps) {
  const config=getConfig();
  const [providers, setProviders] = useState<PortalPurchaseProvider[]>([]);
  const [categories, setCategories] = useState<PortalCategory[]>([]);
  const [tags, setTags] = useState<PortalTag[]>([]);
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [customFields, setCustomFields] = useState<PortalCustomField[]>([]);
  const [customFieldValues, setCustomFieldValues] = useState<Record<number, string>>({});
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState(0);
  const [provider, setProvider] = useState('');
  const [purchaseReference, setPurchaseReference] = useState('');
  const [verifications, setVerifications] = useState<PortalVerification[]>([]);
  // null: nothing chosen yet, 0: a different code is typed, otherwise a purchase already connected to the account.
  const [purchaseChoice, setPurchaseChoice] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const selectedProvider=providers.find(item=>item.slug===provider)??null;
  const savedPurchases = verifications.filter(item => item.status === 'verified' && item.provider === provider);
  const usingNewCode = savedPurchases.length === 0 || purchaseChoice === 0;

  useEffect(() => {
    Promise.all([portalApi.categories(), portalApi.purchaseProviders(), portalApi.tags(), portalApi.verifications().catch(() => [] as PortalVerification[])])
      .then(([categoryData, providerData, tagData, verificationData]) => {
        setVerifications(verificationData);
        setCategories(categoryData);
        setProviders(providerData);
        setTags(tagData);
        setCategoryId(0);
        setProvider(providerData.length===1?providerData[0].slug:'');
      })
      .catch(() => setError('Ticket options could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setCategoriesLoading(true);
    setCustomFields([]);
    setCustomFieldValues({});
    portalApi.customFields(categoryId || null)
      .then(setCustomFields)
      .catch(() => setError('Ticket options could not be loaded.'))
      .finally(() => setCategoriesLoading(false));
  }, [categoryId]);

  const submitTicket = async () => {
    const missing = customFields.find(field => field.is_required && (customFieldValues[field.id] ?? '').trim() === '');
    if (missing) { setError(`${missing.name} is required.`); return; }
    if (content.replace(/<[^>]*>/g, '').trim() === '') { setError('Please describe how we can help.'); return; }
    if (selectedProvider?.license_required && (usingNewCode ? purchaseReference.trim() === '' : purchaseChoice === null)) { setError(savedPurchases.length > 0 && purchaseChoice === null ? 'Select a purchase or enter a different code.' : `${selectedProvider.purchase_field_label} is required.`); return; }
    setSubmitting(true);
    setError(null);

    try {
      const ticket = await portalApi.createTicket({
        subject,
        content,
        category_id: categoryId || null,
        provider,
        purchase_reference: usingNewCode ? purchaseReference.trim() : '',
        purchase_verification_id: !usingNewCode && purchaseChoice ? purchaseChoice : undefined,
        custom_fields: customFieldValues,
        tag_ids: tagIds,
      });
      if (files.length > 0) {
        const uploads = await Promise.allSettled(
          files.map((file) => portalApi.uploadAttachment(
            ticket.id,
            ticket.opening_message_id,
            file,
          )),
        );
        const failedUploads = uploads.filter((result) => result.status === 'rejected').length;
        if (failedUploads > 0) {
          window.sessionStorage.setItem(
            `sbay-ticket-attachment-warning:${ticket.id}`,
            failedUploads === files.length
              ? 'Your ticket was created, but its attachments could not be uploaded. You can attach them in a reply.'
              : `Your ticket was created, but ${failedUploads} attachment${failedUploads === 1 ? '' : 's'} could not be uploaded.`,
          );
        }
      }
      navigate(`/support/tickets/${ticket.id}/`);
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Ticket could not be created.');
      setSubmitting(false);
    }
  };

  const canSubmit = !(categoriesLoading || categoryId === 0 || subject.trim() === '' || (providers.length > 1 && provider === ''));

  return (
    <>
      {submitting ? <Preloader label="Submitting ticket…" /> : null}
      <Modal
        open
        title="Add New Ticket"
        width={800}
        onCancel={close}
        destroyOnHidden
        maskClosable={!submitting}
        footer={
          <Flex justify="flex-end" gap={8}>
            <Button onClick={close} disabled={submitting}>Cancel</Button>
            <Button type="primary" onClick={() => void submitTicket()} loading={submitting} disabled={!canSubmit || loading}>
              Create
            </Button>
          </Flex>
        }
      >
        {loading ? <Typography.Text type="secondary">Loading…</Typography.Text> : (
          <Form layout="vertical" requiredMark>
            {providers.length > 1 ? (
              <Form.Item label={config.purchaseProviderFieldLabel} required>
                <Select
                  value={provider || undefined}
                  placeholder={`-- Select ${config.purchaseProviderFieldLabel} --`}
                  onChange={(value: string) => { setProvider(value); setPurchaseReference(''); setPurchaseChoice(null); }}
                  options={providers.map(item => ({ value: item.slug, label: item.name }))}
                />
              </Form.Item>
            ) : null}
            <Form.Item
              label="Category"
              required
              extra={categories.length === 0 ? 'No active categories are available. Please contact the support team.' : undefined}
            >
              <Select
                value={categoryId || undefined}
                placeholder="-- Select Category --"
                loading={categoriesLoading}
                disabled={categories.length === 0}
                onChange={(value: number) => setCategoryId(value)}
                options={categories.map(category => ({ value: category.id, label: category.name }))}
              />
            </Form.Item>
            <Form.Item label="Subject" required>
              <Input value={subject} onChange={event => setSubject(event.target.value)} maxLength={255} />
            </Form.Item>
            {tags.length ? (
              <Form.Item label="Tags">
                <Select
                  mode="multiple"
                  value={tagIds}
                  placeholder="-- Select Tags --"
                  onChange={(value: number[]) => setTagIds(value)}
                  options={tags.map(tag => ({ value: tag.id, label: tag.name }))}
                />
              </Form.Item>
            ) : null}
            {customFields.map(field => {
              const value = customFieldValues[field.id] ?? '';
              const update = (nextValue: string) => setCustomFieldValues(current => ({ ...current, [field.id]: nextValue }));
              const item = (control: React.ReactNode) => (
                <Form.Item key={field.id} label={field.name} required={field.is_required}>{control}</Form.Item>
              );
              if (field.type === 'textarea') return item(<Input.TextArea rows={4} placeholder={field.placeholder ?? undefined} value={value} onChange={event => update(event.target.value)} />);
              if (field.type === 'select') {
                return item(
                  <Select
                    value={value || undefined}
                    placeholder={`Select ${field.name}`}
                    onChange={(next: string) => update(next)}
                    options={field.options.map(option => ({ value: option, label: option }))}
                  />
                );
              }
              if (field.type === 'checkbox') {
                return (
                  <Form.Item key={field.id}>
                    <Checkbox checked={value === '1'} onChange={event => update(event.target.checked ? '1' : '0')}>{field.name}</Checkbox>
                  </Form.Item>
                );
              }
              return item(<Input type={field.type} placeholder={field.placeholder ?? undefined} value={value} onChange={event => update(event.target.value)} autoComplete="off" />);
            })}
            {selectedProvider && savedPurchases.length > 0 ? (
              <Form.Item
                label="Purchase"
                required={selectedProvider.license_required}
                extra="Use an item already connected to your account, or enter a different code."
              >
                <Select
                  value={purchaseChoice ?? undefined}
                  placeholder="-- Select Purchase --"
                  onChange={(value: number) => setPurchaseChoice(value)}
                  options={[
                    ...savedPurchases.map(item => ({
                      value: item.id,
                      label: (
                        <Flex justify="space-between" gap={8}>
                          <span>{item.product_name ?? selectedProvider.name}</span>
                          <Typography.Text type="secondary">{item.reference}</Typography.Text>
                        </Flex>
                      ),
                    })),
                    { value: 0, label: 'Use a different code' },
                  ]}
                />
              </Form.Item>
            ) : null}
            {selectedProvider && (usingNewCode && (savedPurchases.length === 0 || purchaseChoice === 0)) ? (
              <Form.Item
                label={selectedProvider.purchase_field_label}
                required={selectedProvider.license_required}
                extra={`${selectedProvider.license_required ? 'A valid purchase code/key is required.' : 'Purchase verification is optional.'}${selectedProvider.check_support_expiry ? ' Active support is required.' : ''}`}
              >
                <Input value={purchaseReference} onChange={event => setPurchaseReference(event.target.value)} autoComplete="off" />
              </Form.Item>
            ) : null}
            <Form.Item label="How can we help?" required>
              <RichTextEditor value={content} onChange={setContent} disabled={submitting} />
            </Form.Item>
            {config.fileUploadEnabled ? (
              <FilePicker files={files} onChange={setFiles} disabled={submitting} maxSizeMb={config.fileUploadMaxSizeMb} allowedExtensions={config.fileUploadAllowedExtensions} />
            ) : null}
            {error ? <Alert type="error" showIcon title={error} style={{ marginTop: 16 }} /> : null}
          </Form>
        )}
      </Modal>
    </>
  );
}
