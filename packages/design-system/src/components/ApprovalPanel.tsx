import React, { useState } from 'react';
import { Card } from './Card';
import { Button } from './Button';
import { CheckCircle, XCircle, AlertTriangle } from 'lucide-react';

export interface ApprovalPanelProps {
  title?: string;
  status: 'pending' | 'approved' | 'rejected';
  requiredLevel: string;
  currentApprover?: string;
  comments?: { author: string; text: string; date: string; action: string }[];
  onApprove: (comment: string) => void;
  onReject: (comment: string) => void;
  isLoading?: boolean;
}

export const ApprovalPanel: React.FC<ApprovalPanelProps> = ({
  title = 'Four-Eye Verification / Approval Workflow',
  status,
  requiredLevel,
  currentApprover,
  comments = [],
  onApprove,
  onReject,
  isLoading = false,
}) => {
  const [commentText, setCommentText] = useState('');

  const handleAction = (type: 'approve' | 'reject') => {
    if (type === 'approve') onApprove(commentText);
    else onReject(commentText);
    setCommentText('');
  };

  return (
    <Card
      title={title}
      subtitle={`Required Authorization Threshold: ${requiredLevel}`}
      className="border-s-4 border-s-[var(--color-accent-secondary)]"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
          <div className="flex items-center gap-2">
            {status === 'pending' && <AlertTriangle className="w-5 h-5 text-[var(--color-accent-secondary)] shrink-0" />}
            {status === 'approved' && <CheckCircle className="w-5 h-5 text-[var(--color-success)] shrink-0" />}
            {status === 'rejected' && <XCircle className="w-5 h-5 text-[var(--color-error)] shrink-0" />}
            <div>
              <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                Status: {status.toUpperCase()}
              </div>
              {currentApprover && (
                <div className="text-[11px] text-[var(--color-text-secondary)]">
                  Assigned Auditor: {currentApprover}
                </div>
              )}
            </div>
          </div>
        </div>

        {comments.length > 0 && (
          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Audit Trail &amp; Comments
            </h5>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {comments.map((c, i) => (
                <div key={i} className="p-2.5 rounded-lg bg-[var(--color-surface-elevated)] text-xs border border-[var(--color-border)]">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-semibold text-[var(--color-text-primary)]">{c.author}</span>
                    <span className="text-[10px] text-[var(--color-text-muted)] font-mono">{c.date}</span>
                  </div>
                  <p className="text-[var(--color-text-secondary)]">{c.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {status === 'pending' && (
          <div className="space-y-3 pt-2">
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Enter compliance justification or audit notes..."
              rows={2}
              className="w-full text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] p-2.5 focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleAction('reject')}
                disabled={isLoading}
                className="text-[var(--color-error)] border-[var(--color-error)]/30 hover:bg-[var(--color-error)]/10"
              >
                Reject / Request Revision
              </Button>
              <Button
                variant="success"
                size="sm"
                onClick={() => handleAction('approve')}
                isLoading={isLoading}
              >
                Sign Off &amp; Approve
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
