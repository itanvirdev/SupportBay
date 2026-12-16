import { ArrowLeftOutlined, CheckCircleOutlined, LockOutlined, RollbackOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, Descriptions, Divider, Empty, Flex, Modal, Row, Space, Tag, Typography } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { portalApi } from '../../api/portal';
import type { PortalAttachment, PortalTicketDetail } from '../../api/types';
import { formatDate, formatDateTime } from '../../core/date';
import { PortalState } from '../../components/PortalState';
import { RequestState } from '../../../shared/components/RequestState';
import { FilePicker } from '../../components/FilePicker';
import { getConfig } from '../../core/config';
import { RichTextEditor } from '../../../shared/editor/RichTextEditor';
import { AttachmentPreviewModal, ConversationMessageBlock, type AttachmentPreviewState } from '../../../shared/tickets/ConversationMessageBlock';

interface TicketDetailPageProps {
  ticketId: number;
  navigate: (path: string) => void;
}

export function TicketDetailPage({ ticketId, navigate }: TicketDetailPageProps) {
  const config=getConfig();
  const [detail, setDetail] = useState<PortalTicketDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [transitioning, setTransitioning] = useState(false);
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [preview,setPreview]=useState<AttachmentPreviewState|null>(null);
  const [modal, modalHolder] = Modal.useModal();
  const [creationWarning] = useState<string | null>(() => {
    const key = `sbay-ticket-attachment-warning:${ticketId}`;
    const warning = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    return warning;
  });
  const requestId=useRef(0);
  const mutationPending=useRef(false);

  const loadDetail=useCallback(async(background=false)=>{
    const currentRequest=++requestId.current;
    if(!background)setLoadError(null);
    try{
      const response=await portalApi.ticket(ticketId);
      if(currentRequest===requestId.current)setDetail(response);
    }catch(reason){
      if(!background&&currentRequest===requestId.current)setLoadError(reason instanceof Error?reason.message:'The ticket conversation could not be loaded.');
    }
  },[ticketId]);

  useEffect(()=>{void loadDetail(false);},[loadDetail]);
  useEffect(()=>{
    if(!config.ticketListAutoRefreshEnabled)return;
    const interval=window.setInterval(()=>{
      if(document.hidden||mutationPending.current||submitting||transitioning)return;
      void loadDetail(true);
    },Math.max(5,config.ticketListAutoRefreshInterval)*1000);
    return()=>window.clearInterval(interval);
  },[config.ticketListAutoRefreshEnabled,config.ticketListAutoRefreshInterval,loadDetail,submitting,transitioning]);

  if (!detail && loadError) {
    return <RequestState title="Ticket unavailable" message={loadError} retry={()=>void loadDetail(false)} />;
  }

  if (!detail) {
    return <PortalState loading message="Loading ticket conversation…" />;
  }

  const canReply = ['open', 'pending', 'answered'].includes(detail.ticket.status);

  const submitReply = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    requestId.current++;
    mutationPending.current=true;

    try {
      const message = await portalApi.reply(ticketId, reply);
      const attachments = await Promise.all(
        files.map((file) => portalApi.uploadAttachment(ticketId, message.id, file)),
      );
      setDetail({
        ...detail,
        messages: [...detail.messages, { ...message, attachments }],
      });
      setReply('');
      setFiles([]);
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Reply could not be added.');
    } finally {
      mutationPending.current=false;
      setSubmitting(false);
    }
  };

  const transitionTicket = () => {
    const reopening = ['resolved', 'closed'].includes(detail.ticket.status);
    modal.confirm({
      title: reopening ? 'Reopen ticket' : 'Close ticket',
      content: reopening
        ? 'Reopen this ticket and continue the conversation?'
        : 'Close this ticket? You will not be able to reply until it is reopened.',
      okText: reopening ? 'Reopen' : 'Close ticket',
      onOk: () => runTransition(reopening),
    });
  };

  const runTransition = async (reopening: boolean) => {
    setTransitioning(true);
    setTransitionError(null);
    requestId.current++;
    mutationPending.current=true;

    try {
      const ticket = reopening
        ? await portalApi.reopenTicket(ticketId)
        : await portalApi.closeTicket(ticketId);
      setDetail({ ...detail, ticket });
    } catch (exception) {
      setTransitionError(
        exception instanceof Error
          ? exception.message
          : 'Ticket status could not be changed.',
      );
    } finally {
      mutationPending.current=false;
      setTransitioning(false);
    }
  };

  const downloadAttachment = async (attachment: PortalAttachment) => {
    setDownloadingId(attachment.id);
    setDownloadError(null);

    try {
      const blob = await portalApi.downloadAttachment(attachment.id);
      const url = URL.createObjectURL(blob);
      const previewableMime = attachment.mime_type.startsWith('image/') || attachment.mime_type === 'application/pdf';
      if(config.attachmentPopupPreviewEnabled&&previewableMime){
        setPreview({url,name:attachment.original_name,mime:attachment.mime_type});
        return;
      }
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.original_name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (exception) {
      setDownloadError(
        exception instanceof Error
          ? exception.message
          : 'Attachment could not be downloaded.',
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const closedTicket = ['resolved', 'closed'].includes(detail.ticket.status);
  const statusText = config.ticketStatusLabels[detail.ticket.status] ?? detail.ticket.status;
  const previewable = (mime: string) => config.attachmentPopupPreviewEnabled && (mime.startsWith('image/') || mime === 'application/pdf');

  return (
    <section className="sbay-ticket-detail sbay-detail-card">
      {modalHolder}
      <div className="sbay-conversation-header">
        <Flex align="center" gap={12}>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate('/support/tickets/')} aria-label="Back to tickets" />
          <Flex vertical>
            <Typography.Title level={4} style={{ margin: 0 }}>{detail.ticket.subject}</Typography.Title>
            <Typography.Text type="secondary">Ticket #{detail.ticket.track_id} · Opened {formatDate(detail.ticket.created_at)}</Typography.Text>
          </Flex>
        </Flex>
        <Divider style={{ margin: '12px 0' }} />
        <Flex justify="space-between" align="center" gap={8} wrap>
          <Tag color={closedTicket ? 'default' : 'green'} variant="filled">{statusText}</Tag>
          <Button
            icon={closedTicket ? <RollbackOutlined /> : <CheckCircleOutlined />}
            loading={transitioning}
            onClick={transitionTicket}
          >
            {closedTicket ? 'Reopen ticket' : 'Close ticket'}
          </Button>
        </Flex>
      </div>

      <Flex vertical gap={8} style={{ marginBottom: 16 }}>
        {transitionError ? <Alert type="error" showIcon title={transitionError} /> : null}
        {creationWarning ? <Alert type="warning" showIcon title={creationWarning} /> : null}
        {downloadError ? <Alert type="error" showIcon closable title={downloadError} onClose={() => setDownloadError(null)} /> : null}
      </Flex>

      <Row gutter={[0, 16]} className="sbay-detail-columns">
        <Col xs={24} lg={18} className="sbay-detail-main">
          <Flex vertical gap={16} aria-label="Ticket conversation">
            {canReply ? (
              <Card size="small" title="Add a reply">
                <form onSubmit={submitReply}>
                  <RichTextEditor value={reply} onChange={setReply} disabled={submitting}/>
                  {config.fileUploadEnabled?<FilePicker files={files} onChange={setFiles} disabled={submitting} maxSizeMb={config.fileUploadMaxSizeMb} allowedExtensions={config.fileUploadAllowedExtensions}/>:null}
                  {error ? <Alert type="error" showIcon title={error} style={{ marginTop: 12 }} /> : null}
                  <Button type="primary" htmlType="submit" loading={submitting} style={{ marginTop: 12 }}>
                    {submitting ? 'Sending…' : 'Send reply'}
                  </Button>
                </form>
              </Card>
            ) : (
              <Alert type="info" showIcon title="This ticket is closed to new replies." />
            )}
            <div className="sbay-thread">
            {detail.messages.length === 0 ? (
              <Empty description="No messages have been added yet." />
            ) : detail.messages.map((message, index) => ({ message, index })).reverse().map(({ message, index }) => {
              const agent = message.author_type === 'agent';
              return (
                <ConversationMessageBlock
                  key={message.id}
                  role={agent ? 'agent' : index === 0 ? 'starter' : 'customer'}
                  name={agent ? 'Support team' : 'You'}
                  time={message.created_at}
                  html={message.content}
                  attachments={message.attachments.map((attachment) => ({
                    id: attachment.id,
                    name: attachment.original_name,
                    sizeKb: attachment.file_size / 1024,
                    loading: downloadingId === attachment.id,
                    actionLabel: previewable(attachment.mime_type) ? 'View' : 'Download',
                    open: () => void downloadAttachment(attachment),
                  }))}
                />
              );
            })}
            </div>
          </Flex>
        </Col>

        <Col xs={24} lg={6} className="sbay-detail-side">
          <Flex vertical gap={16}>
            <Card size="small">
              <Flex justify="space-between" align="center">
                <Typography.Text strong>#{detail.ticket.track_id}</Typography.Text>
                <LockOutlined aria-label="Private ticket" />
              </Flex>
            </Card>
            <Card size="small" title="Information" styles={{ header: { background: '#fafafa', minHeight: 38, fontWeight: 500 } }}>
              <Descriptions
                column={1}
                size="small"
                items={[
                  { key: 'category', label: 'Category', children: detail.information.category || 'Uncategorized' },
                  { key: 'status', label: 'Status', children: statusText },
                  ...(detail.tags.length ? [{
                    key: 'tags',
                    label: 'Tags',
                    children: <Space size={[4, 4]} wrap>{detail.tags.map((tag) => <Tag key={tag.id} color={tag.color ?? undefined} variant="outlined">{tag.name}</Tag>)}</Space>,
                  }] : []),
                ]}
              />
            </Card>
            {detail.verification ? (
              <Card size="small" title="Additional Data" styles={{ header: { background: '#fafafa', minHeight: 38, fontWeight: 500 } }}>
                <Descriptions
                  column={1}
                  size="small"
                  items={[
                    { key: 'code', label: 'Purchase Code/Key', children: detail.verification.reference || '—' },
                    { key: 'product', label: 'Product Name', children: detail.verification.product_name || detail.verification.product_id || 'Verified product' },
                    { key: 'license', label: 'License Type', children: detail.verification.license_type || '—' },
                    { key: 'support', label: 'Support Time', children: detail.verification.support_expires_at ? formatDate(detail.verification.support_expires_at) : '—' },
                    { key: 'provider', label: 'Provider', children: detail.verification.provider },
                  ]}
                />
              </Card>
            ) : null}
          </Flex>
        </Col>
      </Row>
      <AttachmentPreviewModal preview={preview} close={() => setPreview(null)} />
    </section>
  );
}
