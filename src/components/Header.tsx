// File: src/components/Header.tsx
import React from 'react';
import { OrgInfo } from '../types';
import {
  BookOpen,
  FileText,
  LockKeyhole,
  Clock,
  Settings,
  Building2,
  School,
  Monitor,
  ChevronDown,
} from 'lucide-react';
import './homepageControls.css';

interface HeaderProps {
  orgInfo?: OrgInfo;
  authStatus: 'REGISTERED' | 'PENDING' | 'UNREGISTERED';
  setShowOrgSettings: (show: boolean) => void;
  setShowGuide: (show: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  orgInfo,
  authStatus,
  setShowOrgSettings,
  setShowGuide,
}) => {
  return (
    <>
      <div className="df-home-topbar">
        <div className="df-home-topbar-inner">
          <div className="df-home-organization">
            <School aria-hidden="true" />

            <span>
              {orgInfo?.orgName || 'CHƯA ĐĂNG KÝ BẢN QUYỀN'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowOrgSettings(true)}
            className="df-home-license-status"
            data-status={authStatus}
          >
            {authStatus === 'REGISTERED' && (
              <>
                <LockKeyhole aria-hidden="true" />
                <span className="df-home-license-full">
                  Bản quyền đang hoạt động
                </span>
                <span className="df-home-license-short">Đã kích hoạt</span>
              </>
            )}

            {authStatus === 'PENDING' && (
              <>
                <Clock aria-hidden="true" />
                <span className="df-home-license-full">
                  Đang chờ cấp quyền
                </span>
                <span className="df-home-license-short">Đang chờ</span>
              </>
            )}

            {authStatus === 'UNREGISTERED' && (
              <>
                <Settings aria-hidden="true" />
                <span className="df-home-license-full">
                  Đăng ký bản quyền
                </span>
                <span className="df-home-license-short">Đăng ký</span>
              </>
            )}
          </button>
        </div>
      </div>

      <header className="df-home-header">
        <div className="df-home-header-inner">
          <div className="df-home-brand">
            <div className="df-home-brand-icon">
              <FileText aria-hidden="true" />
            </div>

            <div>
              <h1 className="df-home-brand-title">
                DocFormat <span>Pro</span>
              </h1>

              <p className="df-home-brand-caption">
                AI Document Engine
              </p>
            </div>
          </div>

          <nav className="df-home-navigation" aria-label="Điều hướng chính">
            <span className="df-home-nav-item" aria-current="page">
              <span>Trang chủ</span>
            </span>

            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="df-home-nav-item df-home-nav-guide"
            >
              Hướng dẫn sử dụng
            </button>

            <span className="df-home-nav-item">
              Lịch sử xử lý
            </span>

            <span className="df-home-nav-item">
              Trợ giúp
            </span>
          </nav>

          <div className="df-home-header-actions">
            <div className="df-home-chip df-home-device-chip">
              <Monitor aria-hidden="true" />
              Xử lý trên thiết bị
            </div>

            <button
              type="button"
              onClick={() => setShowOrgSettings(true)}
              className="df-home-chip df-home-organization-chip"
              aria-label={orgInfo?.orgName || 'Đơn vị sử dụng'}
            >
              <Building2 aria-hidden="true" />

              <span>
                {orgInfo?.orgName || 'Đơn vị sử dụng'}
              </span>

              <ChevronDown className="df-home-chip-chevron" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="df-home-chip df-home-guide-chip"
              aria-label="Mở hướng dẫn sử dụng"
            >
              <BookOpen aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
    </>
  );
};
