'use client'

import { useState, useEffect } from 'react'
import { useSession, useSupabaseClient } from '@supabase/auth-helpers-react'
import { useLocale } from 'i18n/LocaleProvider'
import * as Popover from '@radix-ui/react-popover'
import { Search, FileText, User, Calendar, MessageCircle, CheckCircle, Clock, Filter, Eye, Upload } from 'lucide-react'
import { safeErrorInfo } from '../../../../../../lib/logSafe';

type MedicalCertificate = {
  id: number
  employee_name: string
  certificate_file: string
  absence_start_date: string
  absence_end_date: string
  employee_comment: string | null
  created_at: string
  treated: boolean
  treatment_date: string | null
  company_id?: number
}

export default function MedicalCertificatesPage() {
  const { t } = useLocale()
  const [certificates, setCertificates] = useState<MedicalCertificate[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [search, setSearch] = useState<string>('')
  const [showAll, setShowAll] = useState<boolean>(false)
  const [, setCompanyId] = useState<number | null>(null)
  const [viewingId, setViewingId] = useState<number | null>(null)

  const session = useSession()
  const supabase = useSupabaseClient()

  useEffect(() => {
    if (!session) return

    const fetchCompanyIdAndCertificates = async () => {
      setLoading(true)
      try {
        const { data: userProfile, error: userError } = await supabase
          .from('company_to_users')
          .select('company_id')
          .eq('user_id', session.user.id)
          .single()

        if (userError) {
          console.error(t('medicalCertificates.errors.fetchCompanyId'), userError.message)
          setCertificates([])
          setLoading(false)
          return
        }

        if (!userProfile || !userProfile.company_id) {
          console.warn(t('medicalCertificates.errors.userWithoutCompany'))
          setCertificates([])
          setLoading(false)
          return
        }

        const currentCompanyId = userProfile.company_id
        setCompanyId(currentCompanyId)

        const { data, error } = await supabase
          .from('medical_certificates')
          .select('*')
          .eq('company_id', currentCompanyId)
          .order('created_at', { ascending: false })

        if (error) {
          console.error(t('medicalCertificates.errors.loadCertificates'), error.message)
          setCertificates([])
          return
        }

        const certificatesWithUrl: MedicalCertificate[] = (data || []).map(
          (cert: MedicalCertificate) => ({
            ...cert,
            treated: !!cert.treated,
            treatment_date: cert.treatment_date,
          })
        );

        setCertificates(certificatesWithUrl)
      } catch (err) {
        console.error('Erreur réseau', safeErrorInfo(err))
        setCertificates([])
      } finally {
        setLoading(false)
      }
    }

    fetchCompanyIdAndCertificates()
  }, [session, supabase, t])

  const handleCheckboxChange = async (certId: number, newValue: boolean) => {
    if (!session?.user?.id) {
      alert(t('medicalCertificates.alerts.sessionNotFound'))
      return
    }

    console.log('=== Starting checkbox change ===')
    console.log('CertId:', certId, 'Type:', typeof certId)
    console.log('New value:', newValue)
    console.log('User ID:', session.user.id)

    try {
      const treatmentDate = newValue ? new Date().toISOString() : null
      const userId = session.user.id

      // First, update the medical certificate
      const { error: certError } = await supabase
        .from('medical_certificates')
        .update({ 
          treated: newValue,
          treatment_date: treatmentDate
        })
        .eq('id', certId)
        .select()

      if (certError) {
        console.error('Error updating medical certificate:', certError.message)
        alert(t('medicalCertificates.alerts.updateError'))
        return
      }

      console.log('Medical certificate updated successfully')

      // Use RPC function to get leave requests (bypasses RLS issues)
      const { data: leaveRequests, error: leaveCheckError } = await supabase
        .rpc('get_leave_request_by_medical_cert', { cert_id: certId })

      console.log('Leave requests found:', leaveRequests?.length || 0)

      if (leaveCheckError) {
        console.error('Error checking leave requests:', safeErrorInfo(leaveCheckError))
        // Rollback the medical certificate update
        await supabase
          .from('medical_certificates')
          .update({ 
            treated: !newValue,
            treatment_date: !newValue ? new Date().toISOString() : null
          })
          .eq('id', certId)
        alert(t('medicalCertificates.alerts.leaveRequestError'))
        return
      }

      // If there's a linked leave request, update it
      if (leaveRequests && leaveRequests.length > 0) {
        console.log('Found leave request(s), updating...')
        
        // Use RPC function to update (bypasses RLS issues)
        const { error: leaveUpdateError } = await supabase
          .rpc('update_leave_request_by_medical_cert', {
            cert_id: certId,
            is_confirmed: newValue ? true : null,
            validated: newValue ? true : null,
            validated_by_user: newValue ? userId : null,
            validated_at_time: newValue ? new Date().toISOString() : null
          })

        console.log('Leave request update completed, hadError:', !!leaveUpdateError)

        if (leaveUpdateError) {
          console.error('Error updating leave request:', safeErrorInfo(leaveUpdateError))
          // Rollback the medical certificate update
          await supabase
            .from('medical_certificates')
            .update({ 
              treated: !newValue,
              treatment_date: !newValue ? new Date().toISOString() : null
            })
            .eq('id', certId)
          alert(t('medicalCertificates.alerts.leaveUpdateError'))
          return
        }

        console.log('Leave request updated successfully!')
      } else {
        console.log('No leave request found for this certificate')
      }

      // Success: update local state
      setCertificates((prev) =>
        prev.map((cert) =>
          cert.id === certId 
            ? { 
                ...cert, 
                treated: newValue,
                treatment_date: treatmentDate
              } 
            : cert
        )
      )

      console.log('=== Checkbox change completed successfully ===')
    } catch (err) {
      console.error('Network error during update:', safeErrorInfo(err))
      alert(t('medicalCertificates.alerts.networkError'))
    }
  }

  const handleViewCertificate = async (certId: number) => {
    if (!session?.access_token) {
      alert(t('medicalCertificates.alerts.sessionNotFound'))
      return
    }

    setViewingId(certId)
    try {
      const res = await fetch('/api/medical-certificates/signed-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ certificate_ids: [certId] }),
      })

      if (!res.ok) throw new Error(await res.text())

      const { urls } = await res.json()
      const url = urls?.[certId]
      if (!url) {
        alert(t('medicalCertificates.alerts.updateError'))
        return
      }

      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      console.error('Error generating certificate view URL:', safeErrorInfo(err))
      alert(t('medicalCertificates.alerts.updateError'))
    } finally {
      setViewingId(null)
    }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return t('medicalCertificates.table.noData')
    try {
      const date = new Date(dateString)
      return date.toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return dateString
    }
  }

  const formatSimpleDate = (dateString: string | null) => {
    if (!dateString) return t('medicalCertificates.table.noData')
    try {
      const date = new Date(dateString)
      return date.toLocaleDateString('fr-FR')
    } catch {
      return dateString
    }
  }

  const filteredCertificates = certificates
    .filter((cert) =>
      cert.employee_name.toLowerCase().includes(search.toLowerCase())
    )
    .filter((cert) => (showAll ? true : !cert.treated))

  const treatedCount = certificates.filter(cert => cert.treated).length
  const pendingCount = certificates.filter(cert => !cert.treated).length

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-sm p-8 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-slate-600">{t('medicalCertificates.loading')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div style={{ maxWidth: '1400px', margin: '0 auto', width: '100%' }}>
        
        {/* Header */}
        <div className="text-center mb-8">
          <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
            <FileText className="w-12 h-12 text-brand-600 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-slate-800 mb-2">
              {t('medicalCertificates.title')}
            </h1>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              <div className="inline-flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-full">
                <FileText className="w-4 h-4" />
                <span className="font-semibold">{certificates.length}</span>
                <span>{t('medicalCertificates.stats.total')}</span>
              </div>
              <div className="inline-flex items-center gap-2 bg-amber-500 text-white px-4 py-2 rounded-full">
                <Clock className="w-4 h-4" />
                <span className="font-semibold">{pendingCount}</span>
                <span>{t('medicalCertificates.stats.pending')}</span>
              </div>
              <div className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-full">
                <CheckCircle className="w-4 h-4" />
                <span className="font-semibold">{treatedCount}</span>
                <span>{t('medicalCertificates.stats.treated')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input
                type="text"
                placeholder={t('medicalCertificates.search.placeholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
              />
            </div>
            
            <button
              onClick={() => setShowAll((prev) => !prev)}
              className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all shadow-md hover:shadow-lg transform ${
                showAll 
                  ? 'bg-brand-600 hover:bg-brand-700 text-white ' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <Filter className="w-4 h-4" />
              {showAll ? t('medicalCertificates.search.hideTreated') : t('medicalCertificates.search.showAll')}
            </button>
          </div>
        </div>

        {/* Phone: one card per certificate */}
        <div className="md:hidden space-y-3">
          {filteredCertificates.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm px-4 py-12 text-center">
              <FileText className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-slate-600 mb-2">{t('medicalCertificates.table.empty.title')}</h3>
              <p className="text-slate-500">
                {search ? t('medicalCertificates.table.empty.withSearch') : t('medicalCertificates.table.empty.withoutSearch')}
              </p>
            </div>
          ) : (
            filteredCertificates.map((cert) => (
              <div
                key={cert.id}
                className={`bg-white rounded-xl shadow-sm border p-4 ${!cert.treated ? 'border-yellow-200' : 'border-slate-100'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{cert.employee_name}</p>
                    <p className="text-sm text-slate-600 mt-1 flex items-center gap-1">
                      <Calendar className="w-4 h-4 shrink-0" />
                      {formatSimpleDate(cert.absence_start_date)} – {formatSimpleDate(cert.absence_end_date)}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 shrink-0 cursor-pointer min-h-11">
                    <span className="text-sm text-slate-600">{t('medicalCertificates.table.headers.status')}</span>
                    <input
                      type="checkbox"
                      checked={cert.treated}
                      onChange={(e) => handleCheckboxChange(cert.id, e.target.checked)}
                      className="sr-only"
                    />
                    <div className={`relative w-7 h-7 rounded border-2 flex items-center justify-center transition-all ${
                      cert.treated ? 'bg-green-500 border-green-500' : 'bg-white border-slate-300'
                    }`}>
                      {cert.treated && (
                        <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>
                  </label>
                </div>

                <dl className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <dt className="text-slate-500 flex items-center gap-1"><Upload className="w-4 h-4" />{t('medicalCertificates.table.headers.uploadDate')}</dt>
                  <dd className="text-slate-700 text-right">{formatSimpleDate(cert.created_at)}</dd>
                  <dt className="text-slate-500">{t('medicalCertificates.table.headers.treatmentDate')}</dt>
                  <dd className={`text-right ${cert.treated ? 'text-green-700 font-medium' : 'text-slate-500'}`}>{formatDate(cert.treatment_date)}</dd>
                </dl>

                {cert.employee_comment && (
                  <p className="mt-3 text-sm text-slate-700 bg-slate-50 rounded-lg p-3 whitespace-pre-wrap break-words">
                    <MessageCircle className="w-4 h-4 inline mr-1 text-slate-400" />
                    {cert.employee_comment}
                  </p>
                )}

                {cert.certificate_file && (
                  <button
                    type="button"
                    onClick={() => handleViewCertificate(cert.id)}
                    disabled={viewingId === cert.id}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-brand-50 text-brand-700 font-medium disabled:opacity-50"
                  >
                    <Eye className="w-4 h-4" />
                    {t('medicalCertificates.table.actions.view')}
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {/* Table Container */}
        <div className="hidden md:block bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full" style={{ minWidth: '1100px' }}>
              <thead className="bg-slate-50 ">
                <tr>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-40">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4" />
                      {t('medicalCertificates.table.headers.employeeName')}
                    </div>
                  </th>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-32">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4" />
                      {t('medicalCertificates.table.headers.startDate')}
                    </div>
                  </th>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-32">
                    {t('medicalCertificates.table.headers.endDate')}
                  </th>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-32">
                    {t('medicalCertificates.table.headers.certificate')}
                  </th>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-32">
                    <div className="flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      {t('medicalCertificates.table.headers.uploadDate')}
                    </div>
                  </th>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-40">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="w-4 h-4" />
                      {t('medicalCertificates.table.headers.comment')}
                    </div>
                  </th>
                  <th className="px-4 py-4 text-center font-semibold text-slate-700 w-24">
                    {t('medicalCertificates.table.headers.status')}
                  </th>
                  <th className="px-4 py-4 text-left font-semibold text-slate-700 w-40">
                    {t('medicalCertificates.table.headers.treatmentDate')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCertificates.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center">
                      <FileText className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-slate-600 mb-2">{t('medicalCertificates.table.empty.title')}</h3>
                      <p className="text-slate-500">
                        {search ? t('medicalCertificates.table.empty.withSearch') : t('medicalCertificates.table.empty.withoutSearch')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredCertificates.map((cert) => (
                    <tr 
                      key={cert.id} 
                      className={`border-b border-slate-100 hover:bg-slate-50 transition-colors ${
                        !cert.treated ? 'bg-yellow-25' : ''
                      }`}
                    >
                      <td className="px-4 py-4 font-medium text-slate-800 w-40">
                        <div className="truncate" title={cert.employee_name}>
                          {cert.employee_name}
                        </div>
                      </td>
                      
                      <td className="px-4 py-4 text-slate-700 w-32">
                        {formatSimpleDate(cert.absence_start_date)}
                      </td>
                      
                      <td className="px-4 py-4 text-slate-700 w-32">
                        {formatSimpleDate(cert.absence_end_date)}
                      </td>
                      
                      <td className="px-4 py-4 w-32">
                        {cert.certificate_file ? (
                          <button
                            type="button"
                            onClick={() => handleViewCertificate(cert.id)}
                            disabled={viewingId === cert.id}
                            className="inline-flex items-center gap-2 text-brand-600 hover:text-brand-700 font-medium transition-colors disabled:opacity-50"
                          >
                            <Eye className="w-4 h-4" />
                            {t('medicalCertificates.table.actions.view')}
                          </button>
                        ) : (
                          <span className="text-slate-500">{t('medicalCertificates.table.noData')}</span>
                        )}
                      </td>

                      <td className="px-4 py-4 text-slate-700 w-32">
                        {formatSimpleDate(cert.created_at)}
                      </td>
                      
                      <td className="px-4 py-4 w-40">
                        {cert.employee_comment ? (
                          <Popover.Root>
                            <Popover.Trigger asChild>
                              <button className="p-2 text-slate-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors" aria-label={t('medicalCertificates.table.actions.viewComment')}>
                                <MessageCircle className="w-4 h-4" />
                              </button>
                            </Popover.Trigger>
                            <Popover.Portal>
                              <Popover.Content 
                                side="top" 
                                align="center" 
                                sideOffset={5}
                                className="bg-white rounded-xl shadow-lg border border-slate-200 p-4 z-50"
                                style={{ 
                                  maxWidth: 'min(400px, 90vw)',
                                  maxHeight: '60vh',
                                  overflowY: 'auto'
                                }}
                              >
                                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                                  {cert.employee_comment}
                                </div>
                                <Popover.Arrow className="fill-white stroke-slate-200" />
                              </Popover.Content>
                            </Popover.Portal>
                          </Popover.Root>
                        ) : (
                          <span className="text-slate-500">{t('medicalCertificates.table.noData')}</span>
                        )}
                      </td>
                      
                      <td className="px-4 py-4 text-center w-24">
                        <label className="inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cert.treated}
                            onChange={(e) => handleCheckboxChange(cert.id, e.target.checked)}
                            className="sr-only"
                          />
                          <div className={`relative w-6 h-6 rounded border-2 flex items-center justify-center transition-all ${
                            cert.treated 
                              ? 'bg-green-500 border-green-500' 
                              : 'bg-white border-slate-300 hover:border-slate-400'
                          }`}>
                            {cert.treated && (
                              <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                            )}
                          </div>
                        </label>
                      </td>
                      
                      <td className="px-4 py-4 w-40">
                        <span className={cert.treated ? 'text-green-700 font-medium' : 'text-slate-500'}>
                          {formatDate(cert.treatment_date)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}