from pathlib import Path
import re, subprocess
root=Path('05_Development/backend')
java=root/'src/main/java/com/ecare/backend'
pattern=re.compile(r'^<<<<<<< HEAD\n(.*?)^=======\n(.*?)^>>>>>>> origin/dev_dangpt\n',re.M|re.S)
def resolve(p, choices):
 s=p.read_text(); i=iter(choices)
 def replace(m):
  choice=next(i)
  return choice(m[1],m[2]) if callable(choice) else (m[1] if choice=='ours' else m[2])
 p.write_text(pattern.sub(replace,s))
def append_method(p, method, imports):
 s=subprocess.check_output(['git','show','HEAD:'+str(p)],text=True)
 for line in imports: s=s.replace('import java.util.List;',line+'\nimport java.util.List;',1)
 pos=s.rfind('}')
 p.write_text(s[:pos]+'\n'+method+'\n'+s[pos:])
resolve(java/'dto/appointment/BookablePatientResponse.java', [lambda a,b:b.replace('LocalDate dateOfBirth,\n','LocalDate dateOfBirth, String gender,\n')])
resolve(java/'dto/auth/UserInfoResponse.java', [lambda a,b:'        String cccd,\n'+a,lambda a,b:'                user.getPhone(), user.getCccd(), user.getRole(), gender);\n'])
append_method(java/'repository/AlertRepository.java','    List<Alert> findByTriggeredAtBetween(LocalDateTime from, LocalDateTime to);',['import java.time.LocalDateTime;'])
append_method(java/'repository/VitalReadingRepository.java','''    /** The vital signs recorded for one visit. */
    Optional<VitalReading> findFirstByAppointmentIdOrderByIdDesc(Integer appointmentId);

    List<VitalReading> findByNursingCareOrder_IdOrderByMeasuredAtDesc(Integer nursingCareOrderId);

    boolean existsByNursingCareOrder_Id(Integer nursingCareOrderId);''',['import java.util.Optional;'])
resolve(java/'repository/PatientRepository.java',['ours'])
resolve(java/'repository/AppointmentRepository.java',[lambda a,b:b.replace('a.suggestedReexamDate)','a.suggestedReexamDate, a.checkInTime)'),lambda a,b:a+'\n'+b])
resolve(java/'service/AppointmentService.java',[lambda a,b:b.replace('p.getDateOfBirth(), upcoming','p.getDateOfBirth(), p.getGender(), upcoming')])
resolve(java/'service/PrescriptionService.java',[lambda a,b:a+b,'theirs'])
resolve(root/'src/test/java/com/ecare/backend/controller/ApiResponseContractTest.java',[lambda a,b:b.replace('UserRole.DOCTOR);','UserRole.DOCTOR, null);')])
p=root/'src/test/java/com/ecare/backend/controller/ApiResponseContractTest.java'
s=p.read_text().replace('new UserInfoResponse(6, "Sample", null, "0900000006", UserRole.ELDERLY, "Female")','new UserInfoResponse(6, "Sample", null, "0900000006", null, UserRole.ELDERLY, "Female")')
p.write_text(s)
resolve(root/'src/test/java/com/ecare/backend/service/AppointmentServiceTest.java',[lambda a,b:a+'    }\n\n    @Test\n'+b])
