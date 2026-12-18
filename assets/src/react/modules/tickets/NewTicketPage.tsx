import { useEffect, useState } from 'react';
import { portalApi } from '../../api/portal';
import type { PortalCategory, PortalCustomField, PortalPurchaseProvider, PortalTag } from '../../api/types';
import { FilePicker } from '../../components/FilePicker';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Flex, Form, Input, Select, Typography } from 'antd';
import { PortalState } from '../../components/PortalState';
import { RichTextEditor } from '../../../shared/editor/RichTextEditor';
import { getConfig } from '../../core/config';
import { Preloader } from '../../../shared/components/Preloader';

interface NewTicketPageProps {
  navigate: (path: string) => void;
}

export function NewTicketPage({ navigate }: NewTicketPageProps) {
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
  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const selectedProvider=providers.find(item=>item.slug===provider)??null;

  useEffect(() => {
    Promise.all([portalApi.categories(), portalApi.purchaseProviders(), portalApi.tags()])
      .then(([categoryData, providerData, tagData]) => {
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
    if (selectedProvider?.license_required && purchaseReference.trim() === '') { setError(`${selectedProvider.purchase_field_label} is required.`); return; }
    setSubmitting(true);
    setError(null);

    try {
      const ticket = await portalApi.createTicket({
        subject,
        content,
        category_id: categoryId || null,
        provider,
        purchase_reference: purchaseReference.trim(),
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

  return (
    <Flex vertical gap={16} style={{ maxWidth: 780, margin: '0 auto' }}>
      {submitting ? <Preloader label="Submitting ticket…" /> : null}
      <div>
        <Button type="link" icon={<ArrowLeftOutlined />} style={{ paddingInline: 0 }} onClick={() => navigate('/support/tickets/')}>
          Back to tickets
        </Button>
        <Typography.Title level={3} style={{ margin: 0 }}>Create a ticket</Typography.Title>
        <Typography.Text type="secondary">Tell the support team what you need help with.</Typography.Text>
      </div>

      {loading ? <PortalState loading message="Loading ticket options…" /> : (
        <Card>
          <Form layout="vertical" requiredMark onFinish={() => void submitTicket()}>
            {providers.length > 1 ? (
              <Form.Item label={config.purchaseProviderFieldLabel} required>
                <Select
                  value={provider || undefined}
                  placeholder={`-- Select ${config.purchaseProviderFieldLabel} --`}
                  onChange={(value: string) => { setProvider(value); setPurchaseReference(''); }}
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
            {selectedProvider ? (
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
            <Flex justify="flex-end" style={{ marginTop: 16 }}>
              <Button
                type="primary"
                htmlType="submit"
                loading={submitting}
                disabled={categoriesLoading || categoryId === 0 || subject.trim() === '' || (providers.length > 1 && provider === '')}
              >
                {submitting ? 'Creating…' : 'Create ticket'}
              </Button>
            </Flex>
          </Form>
        </Card>
      )}
    </Flex>
  );
}
